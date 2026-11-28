import 'dotenv/config'
import type { Database } from '../../layers/core/server/db/client'
import { createDatabase, createPool } from '../../layers/core/server/db/client'

/**
 * Integration tests run against a separate database on the same server:
 * `<name>_test`. It is dropped and recreated by tests/integration-setup.ts.
 */
function testUrl(envName: 'DATABASE_URL' | 'DATABASE_ADMIN_URL'): string {
  const base = process.env[envName]
  if (!base) throw new Error(`${envName} is not set (see .env.example)`)
  const url = new URL(base)
  url.pathname = `${url.pathname}_test`
  return url.toString()
}

export const testAppUrl = () => testUrl('DATABASE_URL')
export const testAdminUrl = () => testUrl('DATABASE_ADMIN_URL')

/** Connection as the unprivileged runtime role – row level security applies. */
export function connectAsApp(): { db: Database; close: () => Promise<void> } {
  const pool = createPool(testAppUrl(), 4)
  return { db: createDatabase(pool), close: () => pool.end() }
}

/** Connection as owner – bypasses row level security (fixtures only). */
export function connectAsOwner(): { db: Database; close: () => Promise<void> } {
  const pool = createPool(testAdminUrl(), 2)
  return { db: createDatabase(pool), close: () => pool.end() }
}
