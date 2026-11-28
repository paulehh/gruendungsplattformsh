import { sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'

/**
 * Database access. Explicit imports only so that scripts and tests can use it
 * without Nitro.
 *
 * Runtime code connects as an unprivileged role; row level security then
 * hides every row that does not belong to the organization set by
 * `withTenant`. Queries outside `withTenant` see no tenant data at all.
 */

export type Database = NodePgDatabase
/** Transaction handle with the tenant context applied. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
/** Anything queries can run on. */
export type Queryable = Database | Tx

export interface TenantScope {
  organizationId: string
  userId?: string | null
}

export function createPool(connectionString: string, max = 10): pg.Pool {
  return new pg.Pool({ connectionString, max })
}

export function createDatabase(pool: pg.Pool): Database {
  return drizzle(pool)
}

/**
 * Runs `fn` in a transaction that is bound to one organization. The settings
 * are transaction-local (`set_config(..., true)`), so pooled connections
 * never leak a tenant context into the next request.
 */
export async function withTenant<T>(
  db: Database,
  scope: TenantScope,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.org_id', ${scope.organizationId}, true), set_config('app.user_id', ${scope.userId ?? ''}, true)`,
    )
    return fn(tx)
  })
}

/**
 * Transaction that only knows the user, not yet the organization. Used once
 * per request to look up the user's memberships.
 */
export async function withUser<T>(
  db: Database,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.org_id', '', true), set_config('app.user_id', ${userId}, true)`,
    )
    return fn(tx)
  })
}

/**
 * Transaction that may read the single invitation matching a token hash –
 * nothing else. Used by the public "accept invitation" flow to find out which
 * organization the invitation belongs to.
 */
export async function withInvitationToken<T>(
  db: Database,
  tokenHash: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.org_id', '', true), set_config('app.user_id', '', true), set_config('app.invitation_token_hash', ${tokenHash}, true)`,
    )
    return fn(tx)
  })
}
