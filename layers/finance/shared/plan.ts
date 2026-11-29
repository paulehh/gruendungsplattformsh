import { BP_FULL, applyBp, clampCents, roundCents } from './money'

/**
 * Financial plan of a team (G2, G3): positions with a rule for their monthly
 * values, three scenarios as adjustments of the base plan, and the derived
 * monthly table, yearly sums and key figures. Pure functions; the browser
 * computes live, the server computes the same for the export.
 *
 * Simplified on purpose: net amounts without VAT, income taxes and
 * depreciation; payments fall into the month they are planned for.
 */

export const LINE_KINDS = ['revenue', 'cost', 'investment', 'funding'] as const
export type LineKind = (typeof LINE_KINDS)[number]

/** Planning horizon in months (3, 4 or 5 years). */
export const PLAN_HORIZONS = [36, 48, 60] as const
export const MAX_PLAN_MONTHS = 60
export const MONTHS_PER_YEAR = 12

export const LINE_INTERVALS = [1, 3, 12] as const
export type LineInterval = (typeof LINE_INTERVALS)[number]
export const GROWTH_PERIODS = ['month', 'year'] as const
export type GrowthPeriod = (typeof GROWTH_PERIODS)[number]

export const SCENARIO_KEYS = ['base', 'cautious', 'optimistic'] as const
export type ScenarioKey = (typeof SCENARIO_KEYS)[number]

/** Month indexes count from 0 (= first month of the plan). */
export type LineSource =
  | {
      type: 'recurring'
      amountCents: number
      from: number
      /** Last month (inclusive); `null` = until the end of the plan. */
      to: number | null
      /** Every month, quarter or year. */
      interval: LineInterval
      growthBp: number
      growthPer: GrowthPeriod
    }
  | { type: 'once'; amountCents: number; month: number }
  | { type: 'manual'; values: number[] }
  | {
      /** Quantity × price (revenue) or × unit cost (cost) of a price model. */
      type: 'units'
      units: number
      from: number
      to: number | null
      growthBp: number
      growthPer: GrowthPeriod
    }
export type LineSourceType = LineSource['type']
export const LINE_SOURCE_TYPES = ['recurring', 'once', 'manual', 'units'] as const

export interface PlanLineInput {
  id: string
  kind: LineKind
  label: string
  source: LineSource
  priceModelId: string | null
}

export interface PlanSettings {
  /** First month of the plan, `YYYY-MM`. */
  startMonth: string
  months: number
  openingBalanceCents: number
}

/** Adjustment of the base plan; the base itself is 100 %, 100 %, 0 months. */
export interface ScenarioParams {
  /** Revenue and sold quantities in basis points of the base. */
  revenueBp: number
  /** Costs in basis points of the base. */
  costBp: number
  /** Revenue starts this many months later. */
  delayMonths: number
}
export type ScenarioSet = Record<Exclude<ScenarioKey, 'base'>, ScenarioParams>

export const BASE_SCENARIO: ScenarioParams = { revenueBp: BP_FULL, costBp: BP_FULL, delayMonths: 0 }
export const DEFAULT_SCENARIOS: ScenarioSet = {
  cautious: { revenueBp: 8000, costBp: 11_000, delayMonths: 3 },
  optimistic: { revenueBp: 12_000, costBp: BP_FULL, delayMonths: 0 },
}

export function scenarioParams(scenarios: ScenarioSet, key: ScenarioKey): ScenarioParams {
  return key === 'base' ? BASE_SCENARIO : scenarios[key]
}

// --- months -------------------------------------------------------------------

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/

export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && MONTH_KEY.test(value)
}

/** `YYYY-MM` plus `offset` months. */
export function addMonths(monthKey: string, offset: number): string {
  const match = MONTH_KEY.exec(monthKey)
  if (!match) throw new Error(`Invalid month: ${monthKey}`)
  const total = Number(match[1]) * 12 + Number(match[2]) - 1 + offset
  const year = Math.floor(total / 12)
  return `${year}-${String(total - year * 12 + 1).padStart(2, '0')}`
}

/** All months of a plan as `YYYY-MM`. */
export function planMonths(settings: Pick<PlanSettings, 'startMonth' | 'months'>): string[] {
  return Array.from({ length: settings.months }, (_, index) =>
    addMonths(settings.startMonth, index),
  )
}

/** `YYYY-MM` → `MM/YYYY`. */
export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-')
  return `${month}/${year}`
}

// --- values of a line -------------------------------------------------------

function growthFactor(source: { growthBp: number; growthPer: GrowthPeriod }, elapsed: number) {
  if (source.growthBp === 0) return 1
  const steps = source.growthPer === 'year' ? Math.floor(elapsed / MONTHS_PER_YEAR) : elapsed
  return (1 + source.growthBp / BP_FULL) ** steps
}

/**
 * Monthly values of a line in the base scenario. `unitAmountCents` is the
 * price (revenue) or unit cost (cost) of the linked price model.
 */
export function lineValues(source: LineSource, months: number, unitAmountCents = 0): number[] {
  const values = new Array<number>(months).fill(0)
  switch (source.type) {
    case 'recurring': {
      const last = Math.min(source.to ?? months - 1, months - 1)
      for (let month = source.from; month <= last; month++) {
        const elapsed = month - source.from
        if (elapsed % source.interval !== 0) continue
        values[month] = clampCents(roundCents(source.amountCents * growthFactor(source, elapsed)))
      }
      break
    }
    case 'once':
      if (source.month < months) values[source.month] = source.amountCents
      break
    case 'manual':
      source.values.slice(0, months).forEach((value, month) => {
        values[month] = value
      })
      break
    case 'units': {
      const last = Math.min(source.to ?? months - 1, months - 1)
      for (let month = source.from; month <= last; month++) {
        const units = source.units * growthFactor(source, month - source.from)
        values[month] = clampCents(roundCents(units * unitAmountCents))
      }
      break
    }
  }
  return values
}

/** Moves values `delay` months later; what falls off the end of the plan is dropped. */
export function shiftValues(values: number[], delay: number): number[] {
  if (delay <= 0) return values
  return values.map((_, month) => (month < delay ? 0 : values[month - delay]!))
}

/** Values of a line in a scenario. */
export function scenarioLineValues(
  kind: LineKind,
  source: LineSource,
  base: number[],
  params: ScenarioParams,
): number[] {
  if (kind === 'revenue') {
    return shiftValues(base, params.delayMonths).map((value) => applyBp(value, params.revenueBp))
  }
  if (kind === 'cost') {
    // Quantity-driven costs follow the sold quantity, and the cost level on top.
    if (source.type === 'units') {
      return shiftValues(base, params.delayMonths).map((value) =>
        applyBp(applyBp(value, params.revenueBp), params.costBp),
      )
    }
    return base.map((value) => applyBp(value, params.costBp))
  }
  return base
}

// --- projection ---------------------------------------------------------------

export interface ProjectedLine {
  id: string
  kind: LineKind
  label: string
  values: number[]
  total: number
}

export interface PlanTotals {
  revenue: number[]
  cost: number[]
  /** Revenue − costs (simplified operating result). */
  result: number[]
  investment: number[]
  funding: number[]
  /** Result − investments + funding. */
  cashflow: number[]
  /** Cash at the end of the month, starting from the opening balance. */
  balance: number[]
}

export interface PlanYear {
  /** 0-based plan year. */
  index: number
  fromMonth: string
  toMonth: string
  revenue: number
  cost: number
  result: number
  investment: number
  funding: number
  cashflow: number
  endBalance: number
}

export interface PlanKpis {
  revenue: number
  cost: number
  result: number
  endBalance: number
  minBalance: number
  minBalanceMonth: number
  /** Money needed before any funding and own cash: deepest point of the cumulated result − investments. */
  capitalNeed: number
  /** Liquidity that is still missing with opening balance and funding (0 = never negative). */
  fundingGap: number
  /** First month from which the monthly result is never negative again; `null` = not within the plan. */
  breakEvenMonth: number | null
}

export interface PlanProjection {
  scenario: ScenarioKey
  months: string[]
  lines: ProjectedLine[]
  totals: PlanTotals
  years: PlanYear[]
  kpis: PlanKpis
}

export interface ProjectionInput {
  settings: PlanSettings
  scenarios: ScenarioSet
  lines: ReadonlyArray<PlanLineInput>
  /** Price and unit cost per price model id, for quantity-based lines. */
  unitAmounts: ReadonlyMap<string, { priceCents: number; unitCostCents: number }>
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

function lineBase(line: PlanLineInput, input: ProjectionInput): number[] {
  const unit = line.priceModelId ? input.unitAmounts.get(line.priceModelId) : undefined
  const unitAmount = unit ? (line.kind === 'revenue' ? unit.priceCents : unit.unitCostCents) : 0
  return lineValues(line.source, input.settings.months, unitAmount)
}

export function projectPlan(
  input: ProjectionInput,
  scenario: ScenarioKey = 'base',
): PlanProjection {
  const { settings } = input
  const count = settings.months
  const params = scenarioParams(input.scenarios, scenario)
  const lines = input.lines.map((line) => {
    const values = scenarioLineValues(line.kind, line.source, lineBase(line, input), params)
    return { id: line.id, kind: line.kind, label: line.label, values, total: sum(values) }
  })

  const byKind = (kind: LineKind) => {
    const values = new Array<number>(count).fill(0)
    for (const line of lines) {
      if (line.kind !== kind) continue
      line.values.forEach((value, month) => (values[month]! += value))
    }
    return values
  }
  const revenue = byKind('revenue')
  const cost = byKind('cost')
  const investment = byKind('investment')
  const funding = byKind('funding')
  const result = revenue.map((value, month) => value - cost[month]!)
  const cashflow = result.map((value, month) => value - investment[month]! + funding[month]!)
  const balance: number[] = []
  let cash = settings.openingBalanceCents
  let operating = 0
  let deepestOperating = 0
  for (let month = 0; month < count; month++) {
    cash += cashflow[month]!
    balance.push(cash)
    operating += result[month]! - investment[month]!
    deepestOperating = Math.min(deepestOperating, operating)
  }

  const months = planMonths(settings)
  const years: PlanYear[] = []
  for (let index = 0; index * MONTHS_PER_YEAR < count; index++) {
    const from = index * MONTHS_PER_YEAR
    const to = Math.min(from + MONTHS_PER_YEAR, count)
    const slice = (values: number[]) => sum(values.slice(from, to))
    years.push({
      index,
      fromMonth: months[from]!,
      toMonth: months[to - 1]!,
      revenue: slice(revenue),
      cost: slice(cost),
      result: slice(result),
      investment: slice(investment),
      funding: slice(funding),
      cashflow: slice(cashflow),
      endBalance: balance[to - 1]!,
    })
  }

  // Lowest cash at the end of a month; the first such month if it repeats.
  let minBalanceMonth = 0
  balance.forEach((value, month) => {
    if (value < balance[minBalanceMonth]!) minBalanceMonth = month
  })
  const minBalance = balance[minBalanceMonth] ?? settings.openingBalanceCents

  let breakEvenMonth: number | null = null
  if (revenue.some((value) => value > 0)) {
    for (let month = count - 1; month >= 0 && result[month]! >= 0; month--) breakEvenMonth = month
  }

  return {
    scenario,
    months,
    lines,
    totals: { revenue, cost, result, investment, funding, cashflow, balance },
    years,
    kpis: {
      revenue: sum(revenue),
      cost: sum(cost),
      result: sum(result),
      endBalance: balance[count - 1] ?? settings.openingBalanceCents,
      minBalance,
      minBalanceMonth,
      capitalNeed: Math.max(0, -deepestOperating),
      fundingGap: Math.max(0, -minBalance),
      breakEvenMonth,
    },
  }
}

/** All three scenarios at once, for the comparison. */
export function projectScenarios(input: ProjectionInput): Record<ScenarioKey, PlanProjection> {
  return {
    base: projectPlan(input, 'base'),
    cautious: projectPlan(input, 'cautious'),
    optimistic: projectPlan(input, 'optimistic'),
  }
}
