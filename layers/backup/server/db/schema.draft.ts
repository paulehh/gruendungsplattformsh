// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { bigint, index, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { id, tenantIsolation, timestamptz } from '../../../core/server/db/helpers'
import { organization, user } from '../../../core/server/db/schema'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const backupKind = pgEnum('backup_kind', ['database', 'files', 'organization_export'])
export const backupStatus = pgEnum('backup_status', ['running', 'ok', 'failed'])

/**
 * Log of backup runs as seen by an organization. Platform-wide dumps are an
 * operations concern (scripts/backup.sh); this table makes them visible.
 */
export const backupRun = pgTable(
  'backup_run',
  {
    id: id(),
    organizationId: organizationRef(),
    kind: backupKind('kind').notNull(),
    status: backupStatus('status').notNull().default('running'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    /** Storage key or path – never a public URL. */
    location: text('location'),
    errorSummary: text('error_summary'),
    triggeredBy: userRef('triggered_by'),
    startedAt: timestamptz('started_at').notNull().defaultNow(),
    finishedAt: timestamptz('finished_at'),
  },
  (t) => [
    index('backup_run_org_idx').on(t.organizationId, t.startedAt),
    tenantIsolation('backup_run', t.organizationId),
  ],
)
