// Relative imports on purpose: drizzle-kit does not resolve the `#layers` alias.
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from '../../../core/server/db/schema'
import { createdAt, id } from '../../../core/server/db/helpers'

/**
 * What platform operators did (I8, ADR 0024): creating, renaming and deleting
 * organizations, inviting their admins, granting operators. Platform-wide and
 * kept after an organization is gone, so the organization is a plain id
 * (no foreign key) and the table has no row level security – like
 * `backup_run`. Meta holds ids and counts, never names or e-mail addresses.
 */
export const platformAuditLog = pgTable(
  'platform_audit_log',
  {
    id: id(),
    /** `null` for the command line on the server and after the account was deleted. */
    actorId: uuid('actor_id').references(() => user.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    targetOrganizationId: uuid('target_organization_id'),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('platform_audit_log_created_idx').on(t.createdAt)],
)

/**
 * State of the whole platform – one row (`id = 1`). Maintenance mode (M14):
 * only platform operators may change anything, e.g. while the platform moves
 * to another server. Global, no row level security, no personal data.
 */
export const platformState = pgTable('platform_state', {
  id: integer('id').primaryKey().default(1),
  maintenance: boolean('maintenance').notNull().default(false),
  maintenanceSince: timestamp('maintenance_since', { withTimezone: true }),
})
