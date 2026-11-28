// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { index, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import {
  createdAt,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const transferKind = pgEnum('transfer_kind', ['import', 'export', 'subject_access'])
export const transferFormat = pgEnum('transfer_format', ['csv', 'xlsx', 'json'])
export const transferStatus = pgEnum('transfer_status', ['queued', 'running', 'ok', 'failed'])

/** Import/export job, processed in the background. */
export const transferJob = pgTable(
  'transfer_job',
  {
    id: id(),
    organizationId: organizationRef(),
    kind: transferKind('kind').notNull(),
    format: transferFormat('format').notNull(),
    /** What is transferred, e.g. `crm.teams`, `team:<id>`, `person`. */
    scope: text('scope').notNull(),
    status: transferStatus('status').notNull().default('queued'),
    /** Person a subject access request is about. */
    subjectUserId: userRef('subject_user_id'),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'set null' }),
    /** Result or uploaded file in the file storage; deleted after a retention period. */
    fileKey: text('file_key'),
    errorSummary: text('error_summary'),
    requestedBy: userRef('requested_by'),
    createdAt: createdAt(),
    finishedAt: timestamptz('finished_at'),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('transfer_job_org_idx').on(t.organizationId, t.createdAt),
    tenantIsolation('transfer_job', t.organizationId),
  ],
)
