import { sql } from 'drizzle-orm'
import type { ModuleDefinition } from '../../shared/modules'
import type { AgeRetention } from '../../shared/retention'
import { isAgeRetention } from '../../shared/retention'
import type { Database, Tx } from '../db/client'
import { withTenant } from '../db/client'

/**
 * Automatic deletion (M3, ADR 0022): every rule with `deletedWith: 'age'` in a
 * `module.ts` deletes the rows whose date column is older than the period.
 * Runs daily as job; per organization inside its own transaction with the
 * tenant context (row level security), tables without organization once.
 */
export const RETENTION_JOB = 'core.retention.purge'

const DAY_MS = 86_400_000

export interface PurgeRule {
  table: string
  rule: AgeRetention
}

export function ageRules(modules: readonly ModuleDefinition[]): PurgeRule[] {
  return modules
    .flatMap((mod) => Object.entries(mod.retention ?? {}))
    .flatMap(([table, rule]) => (isAgeRetention(rule) ? [{ table, rule }] : []))
    .sort((a, b) => a.table.localeCompare(b.table))
}

/**
 * Deletes the rows of one table that are past their period. Table and column
 * names come from the module definitions (code), never from user input.
 */
export async function purgeTable(db: Tx, entry: PurgeRule, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - entry.rule.days * DAY_MS)
  const result = await db.execute(
    sql`delete from ${sql.identifier(entry.table)} where ${sql.identifier(entry.rule.after)} < ${cutoff.toISOString()}`,
  )
  return result.rowCount ?? 0
}

export interface PurgeResult {
  organizations: number
  /** Deleted rows per table (only tables with deletions). */
  deleted: Record<string, number>
}

export async function runRetentionPurge(options: {
  db: Database
  modules: readonly ModuleDefinition[]
  now?: Date
}): Promise<PurgeResult> {
  const now = options.now ?? new Date()
  const rules = ageRules(options.modules)
  const deleted: Record<string, number> = {}
  const count = (table: string, rows: number) => {
    if (rows) deleted[table] = (deleted[table] ?? 0) + rows
  }

  const global = rules.filter((entry) => entry.rule.global)
  await options.db.transaction(async (tx) => {
    for (const entry of global) count(entry.table, await purgeTable(tx, entry, now))
  })

  const perTenant = rules.filter((entry) => !entry.rule.global)
  const organizations = await options.db.execute<{ id: string }>(
    sql`select id from app_organization_ids() as id`,
  )
  for (const { id } of organizations.rows) {
    await withTenant(options.db, { organizationId: id, userId: null }, async (tx) => {
      for (const entry of perTenant) count(entry.table, await purgeTable(tx, entry, now))
    })
  }
  return { organizations: organizations.rows.length, deleted }
}
