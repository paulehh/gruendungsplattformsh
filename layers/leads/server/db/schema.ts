import { date, index, integer, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
// Relative imports: this file is also loaded by drizzle-kit and tsx scripts,
// which do not know the `#layers` alias.
import { createdAt, id, tenantIsolation, updatedAt } from '../../../core/server/db/helpers'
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

export const leadsContactKind = pgEnum('leads_contact_kind', [
  'customer',
  'partner',
  'investor',
  'other',
])
export const leadsActivityKind = pgEnum('leads_activity_kind', ['call', 'meeting', 'email', 'note'])

/** Stage of a team's own pipeline (its columns on the Kanban board). */
export const leadsStage = pgTable(
  'leads_stage',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('leads_stage_team_idx').on(t.teamId, t.position),
    tenantIsolation('leads_stage', t.organizationId),
  ],
)

/**
 * A contact of a founding team: a potential customer, partner or investor.
 * Personal data of third parties – data class `personal`; deleted with the team.
 */
export const leadsContact = pgTable(
  'leads_contact',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    company: text('company').notNull().default(''),
    /** Role of the person at the company, e.g. "Einkauf". */
    role: text('role').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    kind: leadsContactKind('kind').notNull().default('customer'),
    /** `null`: not in the pipeline (yet) or its stage was removed. */
    stageId: uuid('stage_id').references(() => leadsStage.id, { onDelete: 'set null' }),
    /** Order inside the stage on the Kanban board. */
    position: integer('position').notNull().default(0),
    notes: text('notes').notNull().default(''),
    nextStep: text('next_step').notNull().default(''),
    nextStepOn: date('next_step_on'),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('leads_contact_team_idx').on(t.teamId),
    index('leads_contact_stage_idx').on(t.stageId, t.position),
    tenantIsolation('leads_contact', t.organizationId),
  ],
)

/** What happened with a contact: call, meeting, e-mail or a note. */
export const leadsActivity = pgTable(
  'leads_activity',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => leadsContact.id, { onDelete: 'cascade' }),
    kind: leadsActivityKind('kind').notNull(),
    body: text('body').notNull(),
    happenedOn: date('happened_on').notNull(),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
  },
  (t) => [
    index('leads_activity_contact_idx').on(t.contactId, t.happenedOn),
    tenantIsolation('leads_activity', t.organizationId),
  ],
)
