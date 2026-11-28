import { sql } from 'drizzle-orm'
import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
// Relative imports: this file is also loaded by drizzle-kit and tsx scripts,
// which do not know the `#layers` alias.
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

export const ipRightKind = pgEnum('ip_right_kind', [
  'patent',
  'utility_model',
  'trademark',
  'design',
])
export const ipRightStatus = pgEnum('ip_right_status', [
  'idea',
  'in_preparation',
  'filed',
  'published',
  'granted',
  'rejected',
  'withdrawn',
  'lapsed',
])

/**
 * An industrial property right of a founding team (or the idea of one).
 * Everything in here is data class `ip_confidential`: until publication an
 * application is secret, and the freedom-to-operate notes always are.
 */
export const ipRight = pgTable(
  'ip_right',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    kind: ipRightKind('kind').notNull(),
    title: text('title').notNull(),
    status: ipRightStatus('status').notNull().default('idea'),
    applicant: text('applicant').notNull().default(''),
    /** Office or territory, e.g. DPMA, EPA, EUIPO, WIPO (PCT). */
    office: text('office').notNull().default(''),
    applicationNumber: text('application_number').notNull().default(''),
    filingDate: date('filing_date'),
    priorityDate: date('priority_date'),
    publicationDate: date('publication_date'),
    grantDate: date('grant_date'),
    /** Costs so far in euros (fees, patent attorney). */
    costsTotal: numeric('costs_total', { precision: 12, scale: 2 }),
    notes: text('notes').notNull().default(''),
    /** Freedom-to-operate notes: third-party rights, assessment, next steps. */
    ftoNotes: text('fto_notes').notNull().default(''),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ip_right_team_idx').on(t.organizationId, t.teamId),
    tenantIsolation('ip_right', t.organizationId),
  ],
)

/** A deadline of a right (priority year, examination request, renewal …). */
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
    note: text('note').notNull().default(''),
    /** Reminder e-mails this many days before the due date (0 = on the day). */
    reminderDays: integer('reminder_days')
      .array()
      .notNull()
      .default(sql`'{30,7}'::integer[]`),
    done: boolean('done').notNull().default(false),
    doneAt: timestamptz('done_at'),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ip_deadline_due_idx').on(t.organizationId, t.dueDate),
    index('ip_deadline_right_idx').on(t.rightId),
    tenantIsolation('ip_deadline', t.organizationId),
  ],
)

/**
 * Reminder e-mails already sent, one row per deadline and stage. The unique
 * key makes sending idempotent across retries and app instances; changing
 * the due date clears the rows so the reminders start over.
 */
export const ipDeadlineReminder = pgTable(
  'ip_deadline_reminder',
  {
    id: id(),
    organizationId: organizationRef(),
    deadlineId: uuid('deadline_id')
      .notNull()
      .references(() => ipDeadline.id, { onDelete: 'cascade' }),
    daysBefore: integer('days_before').notNull(),
    sentAt: timestamptz('sent_at').notNull().defaultNow(),
  },
  (t) => [
    unique('ip_deadline_reminder_stage_key').on(t.deadlineId, t.daysBefore),
    tenantIsolation('ip_deadline_reminder', t.organizationId),
  ],
)

/** A file attached to a right (application, office letters, search report …). */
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
    mime: text('mime').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    uploadedBy: userRef('uploaded_by'),
    uploadedAt: timestamptz('uploaded_at').notNull().defaultNow(),
  },
  (t) => [
    index('ip_document_right_idx').on(t.rightId),
    tenantIsolation('ip_document', t.organizationId),
  ],
)
