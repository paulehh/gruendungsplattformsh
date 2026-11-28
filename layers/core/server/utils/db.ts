import type { Database, TenantScope, Tx } from '../db/client'
import { createDatabase, createPool, withTenant as withTenantOn } from '../db/client'
import { useEnv } from '../env'

let database: Database | undefined

/**
 * Pooled connection as the unprivileged runtime role. Outside `withTenant`
 * row level security hides all tenant data – only use it directly for the
 * global identity tables.
 */
export function useDb(): Database {
  database ??= createDatabase(createPool(useEnv().DATABASE_URL))
  return database
}

/** Transaction bound to one organization (see db/client.ts). */
export function withTenant<T>(scope: TenantScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withTenantOn(useDb(), scope, fn)
}
