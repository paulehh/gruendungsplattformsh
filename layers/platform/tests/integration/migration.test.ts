import { PassThrough, Readable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { withClient } from '../../../../scripts/lib/db'
import { migrateDatabase } from '../../../../scripts/lib/migrate'
import { connectAsOwner, testAdminUrl, testAppUrl } from '../../../../tests/helpers/db'
import type { FileStore } from '../../server/services/migration'
import {
  isPlatformEmpty,
  readMaintenance,
  restorePlatformArchive,
  setMaintenance,
  writePlatformArchive,
} from '../../server/services/migration'

/**
 * Moving the platform (M14): the complete backup of the seeded test database
 * is restored into a second, freshly migrated database – like a new server.
 */
const PASSPHRASE = 'umzug-passwort-2026'

function withDatabase(url: string, name: string): string {
  const parsed = new URL(url)
  parsed.pathname = `/${name}`
  return parsed.toString()
}

const targetName = `${new URL(testAdminUrl()).pathname.slice(1)}_move`
const targetAdmin = withDatabase(testAdminUrl(), targetName)
const targetApp = withDatabase(testAppUrl(), targetName)
const maintenanceUrl = withDatabase(testAdminUrl(), 'postgres')

function memoryStore(
  initial: Record<string, string> = {},
): FileStore & { items: Map<string, Buffer> } {
  const items = new Map<string, Buffer>(
    Object.entries(initial).map(([key, value]) => [key, Buffer.from(value)]),
  )
  return {
    items,
    getKeys: async () => [...items.keys()],
    getItemRaw: async (key) => items.get(key) ?? null,
    setItemRaw: async (key, value) => {
      items.set(key, value)
    },
  }
}

async function count(url: string, sql: string): Promise<number> {
  return withClient(url, async (client) => Number((await client.query(sql)).rows[0].n))
}

let archive: Buffer

beforeAll(async () => {
  await withClient(maintenanceUrl, async (client) => {
    await client.query(
      `drop database if exists ${client.escapeIdentifier(targetName)} with (force)`,
    )
    await client.query(`create database ${client.escapeIdentifier(targetName)}`)
  })
  await migrateDatabase({ adminUrl: targetAdmin, appUrl: targetApp })

  const output = new PassThrough()
  const parts: Buffer[] = []
  output.on('data', (part: Buffer) => parts.push(part))
  await writePlatformArchive({
    adminUrl: testAdminUrl(),
    files: memoryStore({ 'org-a:ip:1.pdf': '%PDF-1.7 Beleg', 'org-b:logo.png': 'PNG' }),
    passphrase: PASSPHRASE,
    output,
  })
  archive = Buffer.concat(parts)
}, 120_000)

afterAll(async () => {
  await withClient(maintenanceUrl, (client) =>
    client.query(`drop database if exists ${client.escapeIdentifier(targetName)} with (force)`),
  )
})

describe('moving the platform to another server (M14)', () => {
  it('only accepts the backup with the right passphrase', async () => {
    expect(await isPlatformEmpty(targetAdmin)).toBe(true)
    await expect(
      restorePlatformArchive({
        adminUrl: targetAdmin,
        appUrl: targetApp,
        files: memoryStore(),
        passphrase: 'ein-falsches-passwort',
        input: Readable.from([archive]),
      }),
    ).rejects.toMatchObject({ code: 'migration_passphrase_wrong' })
    expect(await isPlatformEmpty(targetAdmin)).toBe(true)
  })

  it('restores accounts, contents and files into an empty installation', async () => {
    const files = memoryStore()
    const result = await restorePlatformArchive({
      adminUrl: targetAdmin,
      appUrl: targetApp,
      files,
      passphrase: PASSPHRASE,
      input: Readable.from([archive]),
    })
    expect(result.files).toBe(2)
    expect(files.items.get('org-a:ip:1.pdf')?.toString()).toBe('%PDF-1.7 Beleg')

    for (const table of [
      '"user"',
      'account',
      'two_factor',
      'organization',
      'team',
      'platform_operator',
    ]) {
      expect(await count(targetAdmin, `select count(*) as n from ${table}`)).toBe(
        await count(testAdminUrl(), `select count(*) as n from ${table}`),
      )
    }
    expect(
      await count(
        targetAdmin,
        `select count(*) as n from platform_audit_log where action = 'platform.imported'`,
      ),
    ).toBe(1)
    expect(
      await count(targetAdmin, 'select count(*) as n from platform_state where maintenance'),
    ).toBe(0)

    // The runtime role works there: grants are in place and row level security applies.
    await withClient(targetApp, async (client) => {
      const org = await withClient(
        targetAdmin,
        async (owner) =>
          (await owner.query('select id from organization order by name limit 1')).rows[0]
            .id as string,
      )
      expect(Number((await client.query('select count(*) as n from team')).rows[0].n)).toBe(0)
      await client.query('begin')
      await client.query(`select set_config('app.org_id', $1, true)`, [org])
      expect(
        Number((await client.query('select count(*) as n from team')).rows[0].n),
      ).toBeGreaterThan(0)
      await client.query('rollback')
    })
  }, 120_000)

  it('refuses a second import once the installation has accounts', async () => {
    expect(await isPlatformEmpty(targetAdmin)).toBe(false)
    await expect(
      restorePlatformArchive({
        adminUrl: targetAdmin,
        appUrl: targetApp,
        files: memoryStore(),
        passphrase: PASSPHRASE,
        input: Readable.from([archive]),
      }),
    ).rejects.toMatchObject({ code: 'migration_target_not_empty' })
  })

  it('switches maintenance mode and logs it', async () => {
    const { db, close } = connectAsOwner()
    try {
      await setMaintenance(db, null, true)
      expect((await readMaintenance(db)).maintenance).toBe(true)
      await setMaintenance(db, null, false)
      const state = await readMaintenance(db)
      expect(state).toEqual({ maintenance: false, since: null })
    } finally {
      await withClient(testAdminUrl(), (client) =>
        client.query(`delete from platform_audit_log where action like 'platform.maintenance.%'`),
      )
      await close()
    }
  })
})
