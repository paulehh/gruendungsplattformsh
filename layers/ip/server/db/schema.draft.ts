// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { boolean, date, index, numeric, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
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
const teamRef = () =>
  uuid('team_id')
    .notNull()
    .references(() => team.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const ipRightKind = pgEnum('ip_right_kind', [
  'patent',
  'utility_model',
  'trademark',
  'design',
])
export const ipRightStatus = pgEnum('ip_right_status', [
  'idea',
  'filed',
  'published',
  'granted',
  'rejected',
  'lapsed',
])

export const ipRight = pgTable(
  'ip_right',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    kind: ipRightKind('kind').notNull(),
    title: text('title').notNull(),
    status: ipRightStatus('status').notNull().default('idea'),
    applicant: text('applicant'),
    applicationNumber: text('application_number'),
    filingDate: date('filing_date'),
    priorityDate: date('priority_date'),
    grantDate: date('grant_date'),
    costsTotal: numeric('costs_total', { precision: 12, scale: 2 }),
    notes: text('notes').notNull().default(''),
    /** Freedom-to-operate notes – data class `ip_confidential`. */
    ftoNotes: text('fto_notes').notNull().default(''),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('ip_right_team_idx').on(t.teamId), tenantIsolation('ip_right', t.organizationId)],
)

export const ipDeadline = pgTable(
  'ip_deadline',
  {
    id: id(),
    organizationId: organizationRef(),
    rightId: uuid('right_id')
      .notNull()
      .references(() => ipRight.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    dueDate: date('due_date').notNull(),
    done: boolean('done').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('ip_deadline_due_idx').on(t.organizationId, t.dueDate),
    tenantIsolation('ip_deadline', t.organizationId),
  ],
)

export const ipDocument = pgTable(
  'ip_document',
  {
    id: id(),
    organizationId: organizationRef(),
    rightId: uuid('right_id')
      .notNull()
      .references(() => ipRight.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Key in the file storage (see layers/core/server/utils/files.ts). */
    fileKey: text('file_key').notNull(),
    uploadedBy: userRef('uploaded_by'),
    uploadedAt: timestamptz('uploaded_at').notNull().defaultNow(),
  },
  (t) => [tenantIsolation('ip_document', t.organizationId)],
)
