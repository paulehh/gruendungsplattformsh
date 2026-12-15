import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  uniqueIndex,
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
import { organization, task, team, user } from '../../../core/server/db/schema'

/** Internal note of the advisory team about a founding team. Never shown to founders. */
export const crmNote = pgTable(
  'crm_note',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => user.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('crm_note_team_idx').on(t.teamId, t.createdAt),
    tenantIsolation('crm_note', t.organizationId),
  ],
)

/** Link to a file elsewhere (N1), e.g. the protocol of a meeting. Rights of the note. */
export const crmNoteLink = pgTable(
  'crm_note_link',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id')
      .notNull()
      .references(() => crmNote.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('crm_note_link_note_idx').on(t.noteId),
    check('crm_note_link_https', sql`${t.url} like 'https://%'`),
    tenantIsolation('crm_note_link', t.organizationId),
  ],
)

export const crmAppointmentKindEnum = pgEnum('crm_appointment_kind', [
  'consultation',
  'deadline',
  'event',
])

/**
 * Appointment or deadline. Without a team it is an internal date of the
 * advisory team; with a team it is shown to the team unless `visibleToTeam`
 * is switched off.
 */
export const crmAppointment = pgTable(
  'crm_appointment',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => team.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    kind: crmAppointmentKindEnum('kind').notNull().default('consultation'),
    startsAt: timestamptz('starts_at').notNull(),
    endsAt: timestamptz('ends_at'),
    location: text('location').notNull().default(''),
    visibleToTeam: boolean('visible_to_team').notNull().default(true),
    createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('crm_appointment_org_start_idx').on(t.organizationId, t.startsAt),
    index('crm_appointment_team_idx').on(t.teamId),
    tenantIsolation('crm_appointment', t.organizationId),
  ],
)

export const crmConsultationSourceEnum = pgEnum('crm_consultation_source', ['assistant', 'manual'])
export const crmConsultationStatusEnum = pgEnum('crm_consultation_status', [
  'open',
  'scheduled',
  'done',
  'dismissed',
])

/**
 * A team asks for a personal consultation – either directly or because the AI
 * assistant reached its limits and escalated. Always paired with a task for
 * the advisory team (`taskId`).
 */
export const crmConsultationRequest = pgTable(
  'crm_consultation_request',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    requestedBy: uuid('requested_by').references(() => user.id, { onDelete: 'set null' }),
    source: crmConsultationSourceEnum('source').notNull(),
    /** Topic or reason code (`funding`, `legal`, or a code set by the assistant). */
    reason: text('reason').notNull(),
    summary: text('summary').notNull(),
    status: crmConsultationStatusEnum('status').notNull().default('open'),
    taskId: uuid('task_id').references(() => task.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    resolvedAt: timestamptz('resolved_at'),
  },
  (t) => [
    index('crm_consultation_org_status_idx').on(t.organizationId, t.status, t.createdAt),
    index('crm_consultation_team_idx').on(t.teamId),
    tenantIsolation('crm_consultation_request', t.organizationId),
  ],
)

/**
 * Personal calendar subscription (iCal feed). Only the SHA-256 hash of the
 * token is stored; the feed URL is shown once when it is created. The extra
 * policy lets the public feed endpoint find exactly the row whose hash it
 * was given – before the organization is known – and nothing else.
 */
export const crmCalendarFeed = pgTable(
  'crm_calendar_feed',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamptz('last_used_at'),
  },
  (t) => [
    uniqueIndex('crm_calendar_feed_user_unique').on(t.organizationId, t.userId),
    uniqueIndex('crm_calendar_feed_token_unique').on(t.tokenHash),
    tenantIsolation('crm_calendar_feed', t.organizationId),
    pgPolicy('crm_calendar_feed_token_lookup', {
      as: 'permissive',
      for: 'select',
      to: 'public',
      using: sql`${t.tokenHash} = nullif(current_setting('app.feed_token_hash', true), '')`,
    }),
  ],
)

/**
 * Weekly digest (H8): one row per person and week that got the e-mail. The
 * unique key makes sure a retry of the job never sends it twice.
 */
export const crmDigestDelivery = pgTable(
  'crm_digest_delivery',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Day the digest was due (`YYYY-MM-DD`, the Monday of the run). */
    week: text('week').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('crm_digest_delivery_unique').on(t.organizationId, t.userId, t.week),
    tenantIsolation('crm_digest_delivery', t.organizationId),
  ],
)

/** People of the advisory team who do not want the digest by e-mail (opt-out). */
export const crmDigestOptOut = pgTable(
  'crm_digest_opt_out',
  {
    id: id(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('crm_digest_opt_out_unique').on(t.organizationId, t.userId),
    tenantIsolation('crm_digest_opt_out', t.organizationId),
  ],
)
