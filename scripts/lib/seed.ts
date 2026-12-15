import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { sql } from 'drizzle-orm'
import { modules } from '#gp/modules'
import type { Database } from '../../layers/core/server/db/client'
import { createDatabase, createPool } from '../../layers/core/server/db/client'
import { teamModule } from '../../layers/core/server/db/schema'
import type { SeedOrg, SeedRefs } from '../../layers/core/server/db/seed'
import { seedCore } from '../../layers/core/server/db/seed'
import { teamToggleableModuleIds } from '../../layers/core/shared/modules'

/**
 * Seeds demo data. Each layer may export `seed(db, refs)` from
 * `layers/<module>/server/db/seed.ts`; they run after the core seed, ordered
 * by SEED_ORDER and then alphabetically. Runs as owner (bypasses RLS).
 */
const SEED_ORDER = ['knowledge', 'readiness', 'crm', 'assistant']

type LayerSeed = (db: Database, refs: SeedRefs) => Promise<void>

/** Demo team that keeps the base a new team starts with (M15). */
const BASE_ONLY_TEAMS = ['aquasense']

/** The demo teams have every module that is switched per team (M15). */
async function seedTeamModules(db: Database, refs: SeedRefs) {
  const moduleIds = teamToggleableModuleIds(modules)
  const orgs: SeedOrg[] = [refs.nordstadt, refs.suedhafen]
  const rows = orgs.flatMap((org) =>
    Object.entries(org.teams)
      .filter(([key]) => !BASE_ONLY_TEAMS.includes(key))
      .flatMap(([, teamId]) =>
        moduleIds.map((moduleId) => ({ organizationId: org.id, teamId, moduleId })),
      ),
  )
  if (rows.length > 0) await db.insert(teamModule).values(rows)
}

export async function seedDatabase(options: {
  adminUrl: string
  force?: boolean
  log?: (message: string) => void
}) {
  const log = options.log ?? (() => {})
  const pool = createPool(options.adminUrl, 2)
  const db = createDatabase(pool)
  try {
    const existing = await db.execute<{ count: string }>(sql`select count(*) from organization`)
    if (Number(existing.rows[0]?.count ?? 0) > 0) {
      if (!options.force) {
        log('database already contains data – skipping (use --force to wipe and reseed)')
        return
      }
      const tables = await db.execute<{ tablename: string }>(
        sql`select tablename from pg_tables where schemaname = 'public'`,
      )
      const names = tables.rows.map((row) => `"${row.tablename}"`).join(', ')
      await db.execute(sql.raw(`truncate table ${names} restart identity cascade`))
      log('existing data removed')
    }

    const refs = await seedCore(db)
    await seedTeamModules(db, refs)
    log('core seeded')

    const layersDir = join(process.cwd(), 'layers')
    const layers = readdirSync(layersDir)
      .filter((name) => name !== 'core')
      .sort((a, b) => {
        const ia = SEED_ORDER.indexOf(a)
        const ib = SEED_ORDER.indexOf(b)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b)
      })
    for (const layer of layers) {
      const file = join(layersDir, layer, 'server', 'db', 'seed.ts')
      if (!existsSync(file)) continue
      const mod: { seed?: LayerSeed } = await import(/* @vite-ignore */ pathToFileURL(file).href)
      if (mod.seed) {
        await mod.seed(db, refs)
        log(`${layer} seeded`)
      }
    }
  } finally {
    await pool.end()
  }
}
