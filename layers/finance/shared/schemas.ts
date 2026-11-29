import { z } from 'zod'
import { BP_FULL, MAX_CENTS } from './money'
import type { LineKind, LineSource, ScenarioSet } from './plan'
import {
  GROWTH_PERIODS,
  LINE_INTERVALS,
  LINE_KINDS,
  MAX_PLAN_MONTHS,
  PLAN_HORIZONS,
  SCENARIO_KEYS,
  isMonthKey,
} from './plan'
import type { PricingMethod } from './pricing'
import { PRICING_METHODS, VAT_RATES } from './pricing'

/** Zod schemas and DTO types of the finance module (price models, financial plan). */

export const FINANCE_MAX_PRICE_MODELS = 30
export const FINANCE_MAX_COST_ITEMS = 30
export const FINANCE_MAX_ASSUMPTIONS = 20
export const FINANCE_MAX_LINES = 100
export const FINANCE_MAX_UNITS = 10_000_000

const cents = z.number().int().min(0).max(MAX_CENTS)
const signedCents = z.number().int().min(-MAX_CENTS).max(MAX_CENTS)
const month = z
  .number()
  .int()
  .min(0)
  .max(MAX_PLAN_MONTHS - 1)
/** Growth per period: −50 % to +100 %. */
const growthBp = z.number().int().min(-5000).max(BP_FULL)

// --- price models (G1) ---------------------------------------------------------

const priceModelFields = {
  name: z.string().trim().min(1).max(120),
  /** What one unit is, e.g. "Sensor-Set" or "Lizenz pro Monat". */
  unit: z.string().trim().max(60),
  costItems: z
    .array(z.object({ label: z.string().trim().min(1).max(120), amountCents: cents }))
    .max(FINANCE_MAX_COST_ITEMS),
  method: z.enum(PRICING_METHODS),
  /** Markup 0–1000 % or margin 0–99,99 %, checked below. */
  rateBp: z.number().int().min(0).max(100_000),
  priceCents: cents.nullable(),
  vatBp: z
    .number()
    .int()
    .refine((value) => (VAT_RATES as readonly number[]).includes(value), {
      message: 'invalid_vat',
    }),
  fixedCostsCents: cents.nullable(),
  assumptions: z.array(z.string().trim().min(1).max(500)).max(FINANCE_MAX_ASSUMPTIONS),
}

type PriceModelShape = {
  method?: PricingMethod
  rateBp?: number
  priceCents?: number | null
}

function checkPricing(value: PriceModelShape, issue: (path: string, message: string) => void) {
  if (value.method === 'margin' && value.rateBp !== undefined && value.rateBp >= BP_FULL) {
    issue('rateBp', 'margin_too_high')
  }
  if (value.method === 'price' && value.priceCents == null) issue('priceCents', 'price_required')
}

export const priceModelCreateSchema = z
  .object({
    name: priceModelFields.name,
    unit: priceModelFields.unit.default(''),
    costItems: priceModelFields.costItems.default([]),
    method: priceModelFields.method.default('markup'),
    rateBp: priceModelFields.rateBp.default(0),
    priceCents: priceModelFields.priceCents.default(null),
    vatBp: priceModelFields.vatBp.default(1900),
    fixedCostsCents: priceModelFields.fixedCostsCents.default(null),
    assumptions: priceModelFields.assumptions.default([]),
  })
  .superRefine((value, ctx) =>
    checkPricing(value, (path, message) => ctx.addIssue({ code: 'custom', path: [path], message })),
  )
export type PriceModelCreateInput = z.input<typeof priceModelCreateSchema>

/**
 * Updates send the whole calculation (method, rate and price together), so
 * the combination can be checked without the stored row.
 */
export const priceModelUpdateSchema = z
  .object(priceModelFields)
  .partial()
  .superRefine((value, ctx) =>
    checkPricing(value, (path, message) => ctx.addIssue({ code: 'custom', path: [path], message })),
  )
export type PriceModelUpdateInput = z.input<typeof priceModelUpdateSchema>

// --- plan settings and scenarios (G2, G3) ----------------------------------------

const scenarioParamsSchema = z.object({
  /** 0–300 % of the base. */
  revenueBp: z.number().int().min(0).max(30_000),
  costBp: z.number().int().min(0).max(30_000),
  delayMonths: z.number().int().min(0).max(24),
})

export const planUpdateSchema = z.object({
  startMonth: z.string().refine(isMonthKey, { message: 'invalid_month' }),
  months: z
    .number()
    .int()
    .refine((value) => (PLAN_HORIZONS as readonly number[]).includes(value), {
      message: 'invalid_horizon',
    }),
  openingBalanceCents: cents,
  scenarios: z
    .object({ cautious: scenarioParamsSchema, optimistic: scenarioParamsSchema })
    .optional(),
})
export type PlanUpdateInput = z.input<typeof planUpdateSchema>

// --- lines (G2) -----------------------------------------------------------------

const growth = { growthBp: growthBp.default(0), growthPer: z.enum(GROWTH_PERIODS).default('month') }

export const lineSourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('recurring'),
    amountCents: signedCents,
    from: month,
    to: month.nullable().default(null),
    interval: z.union(LINE_INTERVALS.map((value) => z.literal(value))).default(1),
    ...growth,
  }),
  z.object({ type: z.literal('once'), amountCents: signedCents, month }),
  z.object({ type: z.literal('manual'), values: z.array(signedCents).max(MAX_PLAN_MONTHS) }),
  z.object({
    type: z.literal('units'),
    units: z.number().int().min(0).max(FINANCE_MAX_UNITS),
    from: month,
    to: month.nullable().default(null),
    ...growth,
  }),
])

/** Rules between kind, source and price model (also for updates with the stored row). */
export function lineIssues(line: {
  kind: LineKind
  source: LineSource
  priceModelId: string | null
}): Array<{ path: string; message: string }> {
  const issues: Array<{ path: string; message: string }> = []
  const { source } = line
  if ('to' in source && source.to !== null && source.to < source.from) {
    issues.push({ path: 'source.to', message: 'end_before_start' })
  }
  if (source.type === 'units') {
    if (line.kind !== 'revenue' && line.kind !== 'cost') {
      issues.push({ path: 'source.type', message: 'units_kind' })
    }
    if (!line.priceModelId) issues.push({ path: 'priceModelId', message: 'price_model_required' })
  } else if (line.priceModelId) {
    issues.push({ path: 'priceModelId', message: 'price_model_unused' })
  }
  // Only funding may be negative (repayments of loans).
  if (line.kind !== 'funding') {
    const amounts =
      source.type === 'manual' ? source.values : source.type === 'units' ? [] : [source.amountCents]
    if (amounts.some((value) => value < 0)) {
      issues.push({ path: 'source', message: 'negative_amount' })
    }
  }
  return issues
}

const lineFields = {
  kind: z.enum(LINE_KINDS),
  label: z.string().trim().min(1).max(120),
  source: lineSourceSchema,
  priceModelId: z.uuid().nullable(),
  note: z.string().trim().max(1000),
}

export const lineCreateSchema = z
  .object({
    ...lineFields,
    priceModelId: lineFields.priceModelId.default(null),
    note: lineFields.note.default(''),
  })
  .superRefine((value, ctx) => {
    for (const issue of lineIssues(value)) {
      ctx.addIssue({ code: 'custom', path: issue.path.split('.'), message: issue.message })
    }
  })
export type LineCreateInput = z.input<typeof lineCreateSchema>

/** The kind of a line is fixed; the service checks the rules against the stored row. */
export const lineUpdateSchema = z
  .object({
    label: lineFields.label,
    source: lineFields.source,
    priceModelId: lineFields.priceModelId,
    note: lineFields.note,
  })
  .partial()
export type LineUpdateInput = z.input<typeof lineUpdateSchema>

export const lineMoveSchema = z.object({ direction: z.enum(['up', 'down']) })

// --- export (G4) ------------------------------------------------------------------

export const EXPORT_FORMATS = ['xlsx', 'csv'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export const exportQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('xlsx'),
  /** CSV holds one scenario; the workbook always holds all three. */
  scenario: z.enum(SCENARIO_KEYS).default('base'),
})

// --- DTOs -------------------------------------------------------------------------

export interface FinancePriceModelDto {
  id: string
  name: string
  unit: string
  costItems: Array<{ label: string; amountCents: number }>
  method: PricingMethod
  rateBp: number
  priceCents: number | null
  vatBp: number
  fixedCostsCents: number | null
  assumptions: string[]
  /** Lines of the plan that use this price model. */
  usedBy: number
  updatedAt: string
}

export interface FinanceLineDto {
  id: string
  kind: LineKind
  label: string
  source: LineSource
  priceModelId: string | null
  note: string
  position: number
  updatedAt: string
}

export interface FinancePlanDto {
  startMonth: string
  months: number
  openingBalanceCents: number
  scenarios: ScenarioSet
  updatedAt: string
  updatedByName: string | null
}

/** Everything the finance page of a team needs; the browser computes the projection. */
export interface FinanceTeamDto {
  team: { id: string; name: string }
  plan: FinancePlanDto | null
  lines: FinanceLineDto[]
  priceModels: FinancePriceModelDto[]
}
