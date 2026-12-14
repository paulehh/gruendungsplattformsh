import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { eq } from 'drizzle-orm'
import pg from 'pg'
import { migrateDatabase } from '../../../../scripts/lib/migrate'
import type { Queryable } from '../../../core/server/db/client'
import { logger } from '../../../core/server/utils/logger'
import { DomainError } from '../../../core/shared/errors'
import { platformState } from '../db/schema'
import { recordPlatformAudit } from './audit'
import {
  decryptStream,
  encryptStream,
  END_RECORD,
  MIN_PASSPHRASE_LENGTH,
  readRecords,
  recordHeader,
  RecordKind,
} from './migration-archive'

/**
 * Moving the platform to another server (M14, ADR 0027): maintenance mode,
 * the complete backup (database and files, encrypted with a passphrase) and
 * restoring it into an empty installation. Explicit imports only – the
 * Nitro handlers pass database URLs and the file storage in.
 */

/** The parts of the `files` storage (unstorage) the backup needs. */
export interface FileStore {
  getKeys(base?: string): Promise<string[]>
  getItemRaw(key: string): Promise<unknown>
  setItemRaw(key: string, value: Buffer): Promise<void>
}

export const ARCHIVE_FORMAT = 1

// --- Maintenance mode --------------------------------------------------------------------

let cached: { value: boolean; at: number } | undefined
const CACHE_MS = 3000

export async function readMaintenance(
  db: Queryable,
): Promise<{ maintenance: boolean; since: string | null }> {
  const [row] = await db.select().from(platformState).where(eq(platformState.id, 1))
  return {
    maintenance: row?.maintenance ?? false,
    since: row?.maintenanceSince?.toISOString() ?? null,
  }
}

/** Maintenance flag for every request, cached for a few seconds. */
export async function isMaintenance(db: Queryable): Promise<boolean> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value
  const { maintenance } = await readMaintenance(db)
  cached = { value: maintenance, at: Date.now() }
  return maintenance
}

export function forgetMaintenance(): void {
  cached = undefined
}

export async function setMaintenance(
  db: Queryable,
  actorId: string | null,
  enabled: boolean,
): Promise<void> {
  await db
    .insert(platformState)
    .values({ id: 1, maintenance: enabled, maintenanceSince: enabled ? new Date() : null })
    .onConflictDoUpdate({
      target: platformState.id,
      set: { maintenance: enabled, maintenanceSince: enabled ? new Date() : null },
    })
  await recordPlatformAudit(db, {
    actorId,
    action: enabled ? 'platform.maintenance.on' : 'platform.maintenance.off',
    targetOrganizationId: null,
  })
  cached = { value: enabled, at: Date.now() }
}

// --- PostgreSQL command line tools -------------------------------------------------------

/** Connection of the owner role as libpq environment – the password never shows in `ps`. */
function libpqEnv(url: string): NodeJS.ProcessEnv {
  const parsed = new URL(url)
  return {
    // The tools need PATH (and locale); the database settings come next.
    ...process.env,
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || '5432',
    PGUSER: decodeURIComponent(parsed.username),
    PGPASSWORD: decodeURIComponent(parsed.password),
    PGDATABASE: parsed.pathname.replace(/^\//, ''),
  }
}

function run(command: string, args: string[], url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: libpqEnv(url), stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-4000)
    })
    child.on('error', () => reject(new DomainError('migration_tools_missing', 500)))
    child.on('close', (code) => {
      if (code === 0) return resolve()
      // The message may quote rows of the dump: only at level debug, never to the client.
      logger.error('platform.migration.tool_failed', { tool: command, exitCode: code })
      logger.debug('platform.migration.tool_output', { tool: command, stderr })
      reject(new DomainError('migration_database_failed', 500))
    })
  })
}

// --- Export ------------------------------------------------------------------------------

export function assertPassphrase(passphrase: unknown): asserts passphrase is string {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new DomainError('migration_passphrase_too_short', 400)
  }
}

/**
 * Writes the complete backup into `output`: a dump of the whole database
 * (all organizations, accounts, settings; without owners and grants – the
 * target sets its own) and every stored file. Returns the number of files.
 */
export async function writePlatformArchive(options: {
  adminUrl: string
  files: FileStore
  passphrase: string
  output: Writable
}): Promise<{ files: number }> {
  assertPassphrase(options.passphrase)
  const dir = await mkdtemp(join(tmpdir(), 'gp-export-'))
  try {
    const dumpPath = join(dir, 'database.sql')
    await run('pg_dump', ['--no-owner', '--no-privileges', '--file', dumpPath], options.adminUrl)
    const dumpSize = (await stat(dumpPath)).size
    const keys = await options.files.getKeys()
    const manifest = Buffer.from(
      JSON.stringify({
        format: ARCHIVE_FORMAT,
        createdAt: new Date().toISOString(),
        files: keys.length,
      }),
    )
    const files = options.files

    async function* records(): AsyncGenerator<Buffer> {
      yield recordHeader(RecordKind.MANIFEST, 'manifest.json', manifest.length)
      yield manifest
      yield recordHeader(RecordKind.DATABASE, 'database.sql', dumpSize)
      for await (const chunk of createReadStream(dumpPath)) yield chunk as Buffer
      for (const key of keys) {
        const raw = await files.getItemRaw(key)
        if (raw == null) continue
        const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer)
        yield recordHeader(RecordKind.FILE, key, data.length)
        yield data
      }
      yield END_RECORD
    }

    await pipeline(
      Readable.from(records()),
      createGzip(),
      encryptStream(options.passphrase),
      options.output,
    )
    return { files: keys.length }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// --- Import ------------------------------------------------------------------------------

/** Whether the installation is new: no accounts, no organizations. Owner role (no RLS). */
export async function isPlatformEmpty(adminUrl: string): Promise<boolean> {
  const client = new pg.Client({ connectionString: adminUrl })
  await client.connect()
  try {
    const result = await client.query<{ total: string }>(
      'select (select count(*) from "user") + (select count(*) from organization) as total',
    )
    return Number(result.rows[0]?.total ?? 1) === 0
  } finally {
    await client.end()
  }
}

/**
 * Restores a complete backup into an EMPTY installation (409
 * `migration_target_not_empty` otherwise): replaces the database in one
 * transaction, brings it to the current schema with the grants of this
 * server, then writes the files. Maintenance mode is off afterwards. The
 * caller stops background jobs before and starts them after.
 */
export async function restorePlatformArchive(options: {
  adminUrl: string
  appUrl: string
  files: FileStore
  passphrase: string
  input: Readable
  migrationsFolder?: string
}): Promise<{ files: number }> {
  assertPassphrase(options.passphrase)
  if (!(await isPlatformEmpty(options.adminUrl))) {
    throw new DomainError('migration_target_not_empty', 409)
  }
  const dir = await mkdtemp(join(tmpdir(), 'gp-import-'))
  try {
    const dumpPath = join(dir, 'database.sql')
    const fileNames: string[] = []
    let manifestOk = false
    let databaseSeen = false

    await pipeline(
      options.input,
      decryptStream(options.passphrase),
      createGunzip(),
      async (source: AsyncIterable<Buffer>) => {
        await readRecords(source, async (record) => {
          if (record.kind === RecordKind.MANIFEST) {
            const parts: Buffer[] = []
            for await (const piece of record.data) parts.push(piece)
            const manifest = JSON.parse(Buffer.concat(parts).toString('utf8')) as {
              format?: number
            }
            if (manifest.format !== ARCHIVE_FORMAT) {
              throw new DomainError('migration_archive_unsupported', 400)
            }
            manifestOk = true
          } else if (record.kind === RecordKind.DATABASE) {
            if (!manifestOk) throw new DomainError('migration_archive_invalid', 400)
            await pipeline(Readable.from(record.data), createWriteStream(dumpPath))
            databaseSeen = true
          } else if (record.kind === RecordKind.FILE) {
            if (!manifestOk) throw new DomainError('migration_archive_invalid', 400)
            const parts: Buffer[] = []
            for await (const piece of record.data) parts.push(piece)
            const path = join(dir, `file-${fileNames.length}`)
            await writeFile(path, Buffer.concat(parts))
            fileNames.push(record.name)
          }
        })
      },
    )
    if (!databaseSeen) throw new DomainError('migration_archive_invalid', 400)

    // Someone may have registered in the meantime – check again right before replacing.
    if (!(await isPlatformEmpty(options.adminUrl))) {
      throw new DomainError('migration_target_not_empty', 409)
    }
    const prelude = join(dir, 'prelude.sql')
    await writeFile(
      prelude,
      [
        'drop schema if exists drizzle cascade;',
        'drop schema if exists pgboss cascade;',
        'drop schema public cascade;',
        'create schema public;',
      ].join('\n'),
    )
    await run(
      'psql',
      [
        '--quiet',
        '--no-psqlrc',
        '--set',
        'ON_ERROR_STOP=1',
        '--single-transaction',
        '--file',
        prelude,
        '--file',
        dumpPath,
      ],
      options.adminUrl,
    )

    // Newer migrations of this version, the runtime role and its grants.
    await migrateDatabase({
      adminUrl: options.adminUrl,
      appUrl: options.appUrl,
      migrationsFolder: options.migrationsFolder,
    })

    // The backup was taken in maintenance mode: open the new server right away.
    const client = new pg.Client({ connectionString: options.adminUrl })
    await client.connect()
    try {
      await client.query('update platform_state set maintenance = false, maintenance_since = null')
      await client.query(
        `insert into platform_audit_log (action, meta) values ('platform.imported', $1)`,
        [{ files: fileNames.length }],
      )
    } finally {
      await client.end()
    }

    for (const [index, name] of fileNames.entries()) {
      await options.files.setItemRaw(name, await readFile(join(dir, `file-${index}`)))
    }
    forgetMaintenance()
    return { files: fileNames.length }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
