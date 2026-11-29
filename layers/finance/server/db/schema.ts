import {
  bigint,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
// Relative imports: this file is also loaded by drizzle-kit and tsx scripts,
// which do not know the `#layers` alias.
import { createdAt, id, tenantIsolation, updatedAt } from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'
import type { LineSource, ScenarioSet } from '../../shared/plan'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const teamRef = () =>
  uuid('team_id')
    .notNull()
    .references(() => team.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })
/** Money in whole euro cents (ADR 0020). */
const cents = (name: string) => bigint(name, { mode: 'number' })

export const financePricingMethod = pgEnum('finance_pricing_method', ['markup', 'margin', 'price'])
export const financeLineKind = pgEnum('finance_line_kind', [
  'revenue',
  'cost',
  'investment',
  'funding',
])

/**
 * Price calculation of a product or service of a team (G1). Variable costs
 * per unit are a small list, kept as JSON; rates are basis points.
 */
export const financePriceModel = pgTable(
  'finance_price_model',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    name: text('name').notNull(),
    unit: text('unit').notNull().default(''),
    costItems: jsonb('cost_items')
      .$type<Array<{ label: string; amountCents: number }>>()
      .notNull()
      .default([]),
    method: financePricingMethod('method').notNull().default('markup'),
    rateBp: integer('rate_bp').notNull().default(0),
    /** Net price per unit for the method `price`. */
    priceCents: cents('price_cents'),
    vatBp: integer('vat_bp').notNull().default(1900),
    fixedCostsCents: cents('fixed_costs_cents'),
    assumptions: jsonb('assumptions').$type<string[]>().notNull().default([]),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('finance_price_model_team_idx').on(t.teamId),
    tenantIsolation('finance_price_model', t.organizationId),
  ],
)

/**
 * The financial plan of a team (one per team): horizon, opening balance and
 * the adjustments of the cautious and optimistic scenario (G2, G3).
 */
export const financePlan = pgTable(
  'finance_plan',
  {
    id: id(),
    organizationId: organizationRef(),
    teamId: teamRef(),
    /** First month of the plan, `YYYY-MM`. */
    startMonth: text('start_month').notNull(),
    months: integer('months').notNull().default(36),
    openingBalanceCents: cents('opening_balance_cents').notNull().default(0),
    scenarios: jsonb('scenarios').$type<ScenarioSet>().notNull(),
    updatedBy: userRef('updated_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('finance_plan_team_key').on(t.teamId),
    tenantIsolation('finance_plan', t.organizationId),
  ],
)

/**
 * A position of the plan: revenue, cost, investment or funding with the rule
 * for its monthly values (`source`). Quantity-based lines point to a price
 * model; it cannot be deleted while it is in use.
 */
export const financeLine = pgTable(
  'finance_line',
  {
    id: id(),
    organizationId: organizationRef(),
    /** Redundant to the plan, so the permission check needs no join. */
    teamId: teamRef(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => financePlan.id, { onDelete: 'cascade' }),
    kind: financeLineKind('kind').notNull(),
    label: text('label').notNull(),
    position: integer('position').notNull().default(0),
    source: jsonb('source').$type<LineSource>().notNull(),
    // `no action` instead of `restrict`: checked at the end of the statement,
    // so deleting a team (which cascades to both tables) still works.
    priceModelId: uuid('price_model_id').references(() => financePriceModel.id, {
      onDelete: 'no action',
    }),
    note: text('note').notNull().default(''),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('finance_line_plan_idx').on(t.planId, t.kind, t.position),
    index('finance_line_price_model_idx').on(t.priceModelId),
    tenantIsolation('finance_line', t.organizationId),
  ],
)
