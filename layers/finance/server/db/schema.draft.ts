// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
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

export const financeLineKind = pgEnum('finance_line_kind', [
  'revenue',
  'cost',
  'investment',
  'funding',
])

export const financeScenario = pgTable(
  'finance_scenario',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    isBase: boolean('is_base').notNull().default(false),
    /** Planning horizon in months (36–60). */
    months: integer('months').notNull().default(36),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('finance_scenario_team_idx').on(t.teamId),
    tenantIsolation('finance_scenario', t.organizationId),
  ],
)

export const financeLine = pgTable(
  'finance_line',
  {
    id: id(),
    organizationId: organizationRef(),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => financeScenario.id, { onDelete: 'cascade' }),
    kind: financeLineKind('kind').notNull(),
    label: text('label').notNull(),
    position: integer('position').notNull().default(0),
    /** One value per month in cents. */
    monthlyValues: jsonb('monthly_values').$type<number[]>().notNull().default([]),
  },
  (t) => [tenantIsolation('finance_line', t.organizationId)],
)

export const financePriceModel = pgTable(
  'finance_price_model',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
    marginPercent: numeric('margin_percent', { precision: 5, scale: 2 }).notNull(),
    assumptions: jsonb('assumptions').$type<Record<string, string>>().notNull().default({}),
    createdBy: userRef('created_by'),
    updatedAt: updatedAt(),
  },
  (t) => [tenantIsolation('finance_price_model', t.organizationId)],
)
