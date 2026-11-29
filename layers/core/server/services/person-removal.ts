import { and, eq, sql } from 'drizzle-orm'
import type { Queryable, Tx } from '../db/client'
import { membership, session, user } from '../db/schema'
import { isPlatformOperator } from './platform-operators'

/**
 * Removing a person from an organization (I9, ADR 0023).
 *
 * Every foreign key on `user` already says what happens to a row when the
 * account is deleted: `cascade` = personal data of the person (membership,
 * team membership, private settings, AI conversations), `set null` =
 * authorship that stays without a name. Removal from ONE organization applies
 * the same rules, restricted to that organization – read from the catalog, so
 * a new module's tables are covered without registering anything.
 * Explicit imports only.
 */

/**
 * Global tables (no organization): identity and platform operation (I8). Only
 * touched when the account is deleted.
 */
const IDENTITY_TABLES = new Set([
  'account',
  'session',
  'two_factor',
  'platform_operator',
  'platform_audit_log',
])

export interface PersonReference {
  table: string
  column: string
  onDelete: 'cascade' | 'set_null'
  /** `false` only for the global identity tables. */
  hasOrganization: boolean
}

/** All columns with a foreign key on `user(id)`, read from the database catalog. */
export async function personReferences(db: Queryable): Promise<PersonReference[]> {
  const result = await db.execute<{
    table_name: string
    column_name: string
    delete_rule: string
    has_organization: boolean
  }>(sql`
    select c.conrelid::regclass::text as table_name,
           a.attname as column_name,
           c.confdeltype as delete_rule,
           exists (
             select 1 from pg_attribute o
             where o.attrelid = c.conrelid and o.attname = 'organization_id' and not o.attisdropped
           ) as has_organization
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid = 'public."user"'::regclass
    order by 1, 2
  `)
  return result.rows.map((row) => {
    if (row.delete_rule !== 'c' && row.delete_rule !== 'n') {
      // `restrict`/`no action` would block deleting accounts – a schema bug.
      throw new Error(`unsupported delete rule on ${row.table_name}.${row.column_name}`)
    }
    return {
      table: row.table_name.replace(/^"|"$/g, ''),
      column: row.column_name,
      onDelete: row.delete_rule === 'c' ? 'cascade' : 'set_null',
      hasOrganization: row.has_organization,
    }
  })
}

export interface RemovalResult {
  /** Rows of the person that were deleted (membership, team membership, settings, …). */
  deleted: number
  /** Rows that stay, but no longer name the person (notes, assessments, tasks, …). */
  anonymized: number
}

/**
 * Deletes the person's own rows and removes their name from all other rows –
 * in this organization only. Runs inside `withTenant` for that organization:
 * row level security limits every statement to it as a second safeguard.
 */
export async function removePersonFromOrganization(
  tx: Tx,
  organizationId: string,
  userId: string,
): Promise<RemovalResult> {
  const references = await personReferences(tx)
  const unscoped = references.filter(
    (ref) => !ref.hasOrganization && !IDENTITY_TABLES.has(ref.table),
  )
  if (unscoped.length) {
    // A table that names a person but belongs to no organization cannot be
    // cleaned up per organization – fail instead of leaving data behind.
    throw new Error(`person references without organization_id: ${unscoped.map((r) => r.table)}`)
  }

  const result: RemovalResult = { deleted: 0, anonymized: 0 }
  const scoped = references.filter((ref) => ref.hasOrganization)
  // Anonymize first, then delete: deleting may cascade into rows that would
  // otherwise be counted twice.
  for (const ref of scoped.filter((r) => r.onDelete === 'set_null')) {
    const updated = await tx.execute(
      sql`update ${sql.identifier(ref.table)} set ${sql.identifier(ref.column)} = null
          where organization_id = ${organizationId} and ${sql.identifier(ref.column)} = ${userId}`,
    )
    result.anonymized += updated.rowCount ?? 0
  }
  for (const ref of scoped.filter((r) => r.onDelete === 'cascade')) {
    const deleted = await tx.execute(
      sql`delete from ${sql.identifier(ref.table)}
          where organization_id = ${organizationId} and ${sql.identifier(ref.column)} = ${userId}`,
    )
    result.deleted += deleted.rowCount ?? 0
  }
  return result
}

/**
 * Runs `fn` while the transaction acts as `userId` (`app.user_id`), so that
 * row level security shows that person's memberships in every organization.
 * Restores the acting person afterwards.
 */
async function asPerson<T>(
  tx: Tx,
  userId: string,
  actingUserId: string,
  fn: () => Promise<T>,
): Promise<T> {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
  try {
    return await fn()
  } finally {
    await tx.execute(sql`select set_config('app.user_id', ${actingUserId}, true)`)
  }
}

/**
 * Deletes the account (name, e-mail, password, sessions) when the person no
 * longer belongs to any organization – not even with a deactivated
 * membership. Platform operators keep their account (I8). The user row is
 * locked, so an invitation accepted at the same moment waits and then fails
 * instead of losing its membership.
 */
export async function deleteAccountIfUnused(
  tx: Tx,
  userId: string,
  actingUserId: string,
): Promise<boolean> {
  return asPerson(tx, userId, actingUserId, async () => {
    const [locked] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, userId))
      .for('update')
    if (!locked || (await isPlatformOperator(tx, userId))) return false
    const [remaining] = await tx
      .select({ id: membership.id })
      .from(membership)
      .where(eq(membership.userId, userId))
      .limit(1)
    if (remaining) return false
    await tx.delete(user).where(eq(user.id, userId))
    return true
  })
}

/**
 * Ends all sessions of a person without any active membership (after a
 * deactivation). People who still work in another organization – or operate
 * the platform (I8) – stay signed in.
 */
export async function endSessionsWithoutMembership(
  tx: Tx,
  userId: string,
  actingUserId: string,
): Promise<number> {
  return asPerson(tx, userId, actingUserId, async () => {
    const [active] = await tx
      .select({ id: membership.id })
      .from(membership)
      .where(and(eq(membership.userId, userId), eq(membership.status, 'active')))
      .limit(1)
    if (active || (await isPlatformOperator(tx, userId))) return 0
    const ended = await tx.delete(session).where(eq(session.userId, userId))
    return ended.rowCount ?? 0
  })
}
