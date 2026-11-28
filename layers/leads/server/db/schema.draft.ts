// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { index, integer, pgEnum, pgTable, text, uuid } from 'drizzle-orm/pg-core'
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

export const leadsContactKind = pgEnum('leads_contact_kind', [
  'customer',
  'partner',
  'investor',
  'other',
])

/** Pipeline stage of one team. */
export const leadsStage = pgTable(
  'leads_stage',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [tenantIsolation('leads_stage', t.organizationId)],
)

/** Personal data of third parties – data class `personal`. */
export const leadsContact = pgTable(
  'leads_contact',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    company: text('company'),
    email: text('email'),
    phone: text('phone'),
    kind: leadsContactKind('kind').notNull().default('customer'),
    stageId: uuid('stage_id').references(() => leadsStage.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    nextStepAt: timestamptz('next_step_at'),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('leads_contact_team_idx').on(t.teamId),
    tenantIsolation('leads_contact', t.organizationId),
  ],
)

export const leadsActivity = pgTable(
  'leads_activity',
  {
    id: id(),
    organizationId: organizationRef(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => leadsContact.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    body: text('body').notNull().default(''),
    happenedAt: timestamptz('happened_at').notNull().defaultNow(),
    createdBy: userRef('created_by'),
  },
  (t) => [tenantIsolation('leads_activity', t.organizationId)],
)
