import { sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { pgPolicy, timestamp, uuid } from 'drizzle-orm/pg-core'

/**
 * Building blocks shared by the schema files of all layers.
 * Explicit imports only – this file is also loaded by drizzle-kit and scripts.
 */

/** Organization of the current request, set per transaction (see client.ts). */
export const currentOrgId = sql`nullif(current_setting('app.org_id', true), '')::uuid`
/** User of the current request, set per transaction (see client.ts). */
export const currentUserId = sql`nullif(current_setting('app.user_id', true), '')::uuid`

export const id = () => uuid('id').primaryKey().defaultRandom()

export const createdAt = () =>
  timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()

export const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())

export const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })

/**
 * Row level security policy that confines a table to the current
 * organization. Every table with an `organization_id` MUST use this:
 *
 *   pgTable('thing', { organizationId: organizationRef(), ... },
 *     (t) => [tenantIsolation('thing', t.organizationId)])
 */
export function tenantIsolation(tableName: string, organizationId: AnyPgColumn) {
  return pgPolicy(`${tableName}_tenant_isolation`, {
    as: 'permissive',
    for: 'all',
    to: 'public',
    using: sql`${organizationId} = ${currentOrgId}`,
    withCheck: sql`${organizationId} = ${currentOrgId}`,
  })
}
