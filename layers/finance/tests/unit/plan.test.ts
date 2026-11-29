import { describe, expect, it } from 'vitest'
import type { LineSource, PlanLineInput, ProjectionInput } from '../../shared/plan'
import {
  addMonths,
  DEFAULT_SCENARIOS,
  isMonthKey,
  lineValues,
  monthLabel,
  planMonths,
  projectPlan,
  projectScenarios,
  scenarioLineValues,
  shiftValues,
} from '../../shared/plan'
import { lineCreateSchema, lineIssues, planUpdateSchema } from '../../shared/schemas'

const PRICE_ID = '00000000-0000-4000-8000-0000000000a1'

describe('months', () => {
  it('adds months across years', () => {
    expect(addMonths('2027-01', 0)).toBe('2027-01')
    expect(addMonths('2027-11', 3)).toBe('2028-02')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2027-01', 59)).toBe('2031-12')
    expect(planMonths({ startMonth: '2027-04', months: 36 })).toHaveLength(36)
    expect(monthLabel('2027-04')).toBe('04/2027')
  })

  it('validates month keys', () => {
    expect(isMonthKey('2027-12')).toBe(true)
    expect(isMonthKey('2027-13')).toBe(false)
    expect(isMonthKey('2027-1')).toBe(false)
    expect(() => addMonths('27-01', 1)).toThrow()
  })
})

describe('values of a line', () => {
  const recurring = (overrides: Partial<Extract<LineSource, { type: 'recurring' }>> = {}) =>
    ({
      type: 'recurring',
      amountCents: 100_000,
      from: 0,
      to: null,
      interval: 1,
      growthBp: 0,
      growthPer: 'month',
      ...overrides,
    }) as const

  it('repeats an amount from a month on', () => {
    const values = lineValues(recurring({ from: 2, to: 4 }), 6)
    expect(values).toEqual([0, 0, 100_000, 100_000, 100_000, 0])
  })

  it('grows per month, compounded and rounded per month', () => {
    const values = lineValues(recurring({ amountCents: 1000, growthBp: 1000 }), 4)
    expect(values).toEqual([1000, 1100, 1210, 1331])
  })

  it('grows per year in steps', () => {
    const values = lineValues(recurring({ growthBp: 300, growthPer: 'year' }), 25)
    expect(values[11]).toBe(100_000)
    expect(values[12]).toBe(103_000)
    expect(values[24]).toBe(106_090)
  })

  it('books quarterly and yearly amounts', () => {
    expect(lineValues(recurring({ interval: 3, from: 1 }), 8)).toEqual([
      0, 100_000, 0, 0, 100_000, 0, 0, 100_000,
    ])
    const yearly = lineValues(recurring({ interval: 12 }), 36)
    expect(yearly.filter((value) => value > 0)).toHaveLength(3)
    expect(yearly[24]).toBe(100_000)
  })

  it('books a one-time amount and manual values inside the plan only', () => {
    expect(lineValues({ type: 'once', amountCents: 5000, month: 1 }, 3)).toEqual([0, 5000, 0])
    expect(lineValues({ type: 'once', amountCents: 5000, month: 40 }, 36).some(Boolean)).toBe(false)
    expect(lineValues({ type: 'manual', values: [1, 2, 3, 4] }, 3)).toEqual([1, 2, 3])
    expect(lineValues({ type: 'manual', values: [7] }, 3)).toEqual([7, 0, 0])
  })

  it('multiplies quantities with the unit amount', () => {
    const source: LineSource = {
      type: 'units',
      units: 10,
      from: 1,
      to: null,
      growthBp: 5000,
      growthPer: 'month',
    }
    expect(lineValues(source, 4, 7000)).toEqual([0, 70_000, 105_000, 157_500])
  })

  it('caps absurd growth', () => {
    const values = lineValues(recurring({ amountCents: 1e11, growthBp: 10_000 }), 60)
    expect(values[59]).toBe(1e12)
  })
})

describe('scenarios', () => {
  const units: LineSource = {
    type: 'units',
    units: 1,
    from: 0,
    to: null,
    growthBp: 0,
    growthPer: 'month',
  }
  const fixed: LineSource = { type: 'manual', values: [] }
  const params = { revenueBp: 8000, costBp: 11_000, delayMonths: 2 }

  it('shifts values later and drops the overflow', () => {
    expect(shiftValues([1, 2, 3, 4], 2)).toEqual([0, 0, 1, 2])
    expect(shiftValues([1, 2], 0)).toEqual([1, 2])
  })

  it('delays and scales revenue', () => {
    expect(scenarioLineValues('revenue', fixed, [1000, 1000, 1000, 1000], params)).toEqual([
      0, 0, 800, 800,
    ])
  })

  it('scales fixed costs, and quantity costs with the quantity too', () => {
    expect(scenarioLineValues('cost', fixed, [1000, 1000], params)).toEqual([1100, 1100])
    expect(scenarioLineValues('cost', units, [1000, 1000, 1000], params)).toEqual([0, 0, 880])
  })

  it('leaves investments and funding alone', () => {
    expect(scenarioLineValues('investment', fixed, [500], params)).toEqual([500])
    expect(scenarioLineValues('funding', fixed, [500], params)).toEqual([500])
  })
})

describe('projection', () => {
  const line = (
    id: string,
    kind: PlanLineInput['kind'],
    source: LineSource,
    priceModelId: string | null = null,
  ): PlanLineInput => ({ id, kind, label: id, source, priceModelId })

  const input: ProjectionInput = {
    settings: { startMonth: '2027-01', months: 36, openingBalanceCents: 1_000_000 },
    scenarios: DEFAULT_SCENARIOS,
    unitAmounts: new Map([[PRICE_ID, { priceCents: 10_000, unitCostCents: 4000 }]]),
    lines: [
      line(
        'sales',
        'revenue',
        { type: 'units', units: 10, from: 3, to: null, growthBp: 1000, growthPer: 'month' },
        PRICE_ID,
      ),
      line(
        'material',
        'cost',
        { type: 'units', units: 10, from: 3, to: null, growthBp: 1000, growthPer: 'month' },
        PRICE_ID,
      ),
      line('rent', 'cost', {
        type: 'recurring',
        amountCents: 200_000,
        from: 0,
        to: null,
        interval: 1,
        growthBp: 0,
        growthPer: 'month',
      }),
      line('laptop', 'investment', { type: 'once', amountCents: 300_000, month: 0 }),
      line('grant', 'funding', { type: 'once', amountCents: 2_000_000, month: 2 }),
    ],
  }

  it('sums kinds, result, cash flow and balance per month', () => {
    const plan = projectPlan(input)
    expect(plan.months[0]).toBe('2027-01')
    expect(plan.totals.revenue.slice(0, 5)).toEqual([0, 0, 0, 100_000, 110_000])
    expect(plan.totals.cost.slice(0, 5)).toEqual([200_000, 200_000, 200_000, 240_000, 244_000])
    expect(plan.totals.result[3]).toBe(-140_000)
    expect(plan.totals.cashflow[0]).toBe(-500_000)
    expect(plan.totals.balance.slice(0, 3)).toEqual([500_000, 300_000, 2_100_000])
    expect(plan.lines.find((entry) => entry.id === 'rent')!.total).toBe(36 * 200_000)
  })

  it('computes yearly sums and the balance at year end', () => {
    const plan = projectPlan(input)
    expect(plan.years).toHaveLength(3)
    expect(plan.years[0]).toMatchObject({ index: 0, fromMonth: '2027-01', toMonth: '2027-12' })
    const sum = plan.years.reduce((total, year) => total + year.revenue, 0)
    expect(sum).toBe(plan.kpis.revenue)
    expect(plan.years[2]!.endBalance).toBe(plan.kpis.endBalance)
    expect(plan.years[0]!.endBalance).toBe(plan.totals.balance[11])
  })

  it('finds capital need, funding gap and break-even', () => {
    const plan = projectPlan(input)
    // Before the grant: 3 months of rent and the laptop, then losses until sales carry.
    expect(plan.kpis.capitalNeed).toBeGreaterThan(900_000)
    expect(plan.kpis.fundingGap).toBe(0)
    expect(plan.kpis.minBalance).toBe(300_000)
    expect(plan.kpis.minBalanceMonth).toBe(1)
    const month = plan.kpis.breakEvenMonth!
    expect(plan.totals.result[month]).toBeGreaterThanOrEqual(0)
    expect(plan.totals.result[month - 1]).toBeLessThan(0)
  })

  it('reports a funding gap without the grant', () => {
    const plan = projectPlan({ ...input, lines: input.lines.filter((l) => l.id !== 'grant') })
    expect(plan.kpis.fundingGap).toBe(-plan.kpis.minBalance)
    expect(plan.kpis.fundingGap).toBe(plan.kpis.capitalNeed - 1_000_000)
  })

  it('has no break-even without revenue', () => {
    const plan = projectPlan({ ...input, lines: [] })
    expect(plan.kpis.breakEvenMonth).toBeNull()
    expect(plan.kpis.endBalance).toBe(1_000_000)
    expect(plan.kpis.fundingGap).toBe(0)
  })

  it('compares the three scenarios', () => {
    const all = projectScenarios(input)
    expect(all.cautious.kpis.revenue).toBeLessThan(all.base.kpis.revenue)
    expect(all.optimistic.kpis.revenue).toBeGreaterThan(all.base.kpis.revenue)
    expect(all.cautious.totals.revenue.slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0])
    expect(all.cautious.kpis.endBalance).toBeLessThan(all.base.kpis.endBalance)
    // Investments and funding are the same in every scenario.
    expect(all.cautious.totals.funding).toEqual(all.base.totals.funding)
  })
})

describe('line rules', () => {
  const recurring: LineSource = {
    type: 'recurring',
    amountCents: 1000,
    from: 0,
    to: null,
    interval: 1,
    growthBp: 0,
    growthPer: 'month',
  }

  it('accepts a simple line and fills defaults', () => {
    const parsed = lineCreateSchema.parse({
      kind: 'cost',
      label: ' Miete ',
      source: { type: 'recurring', amountCents: 50_000, from: 0 },
    })
    expect(parsed.label).toBe('Miete')
    expect(parsed.source).toEqual({ ...recurring, amountCents: 50_000 })
    expect(parsed.priceModelId).toBeNull()
  })

  it('allows negative amounts only for funding', () => {
    const repayment = { type: 'once', amountCents: -5000, month: 3 } as const
    expect(lineIssues({ kind: 'funding', source: repayment, priceModelId: null })).toEqual([])
    expect(lineIssues({ kind: 'cost', source: repayment, priceModelId: null })).toEqual([
      { path: 'source', message: 'negative_amount' },
    ])
    expect(
      lineIssues({
        kind: 'revenue',
        source: { type: 'manual', values: [1, -1] },
        priceModelId: null,
      }),
    ).toHaveLength(1)
  })

  it('ties quantity lines to a price model and to revenue or cost', () => {
    const units: LineSource = {
      type: 'units',
      units: 5,
      from: 0,
      to: null,
      growthBp: 0,
      growthPer: 'month',
    }
    expect(lineIssues({ kind: 'revenue', source: units, priceModelId: PRICE_ID })).toEqual([])
    expect(
      lineIssues({ kind: 'investment', source: units, priceModelId: PRICE_ID }).map(
        (issue) => issue.message,
      ),
    ).toEqual(['units_kind'])
    expect(
      lineIssues({ kind: 'revenue', source: units, priceModelId: null }).map((i) => i.message),
    ).toEqual(['price_model_required'])
    expect(
      lineIssues({ kind: 'cost', source: recurring, priceModelId: PRICE_ID }).map((i) => i.message),
    ).toEqual(['price_model_unused'])
  })

  it('rejects an end before the start and months outside five years', () => {
    expect(
      lineIssues({ kind: 'cost', source: { ...recurring, from: 5, to: 2 }, priceModelId: null }),
    ).toEqual([{ path: 'source.to', message: 'end_before_start' }])
    expect(
      lineCreateSchema.safeParse({
        kind: 'cost',
        label: 'X',
        source: { type: 'once', amountCents: 1, month: 60 },
      }).success,
    ).toBe(false)
    expect(
      lineCreateSchema.safeParse({
        kind: 'cost',
        label: 'X',
        source: { ...recurring, interval: 2 },
      }).success,
    ).toBe(false)
  })

  it('checks the plan settings', () => {
    const valid = { startMonth: '2027-01', months: 48, openingBalanceCents: 0 }
    expect(planUpdateSchema.safeParse(valid).success).toBe(true)
    expect(planUpdateSchema.safeParse({ ...valid, months: 24 }).success).toBe(false)
    expect(planUpdateSchema.safeParse({ ...valid, startMonth: '2027-1' }).success).toBe(false)
    expect(
      planUpdateSchema.safeParse({
        ...valid,
        scenarios: {
          cautious: { revenueBp: 8000, costBp: 11_000, delayMonths: 30 },
          optimistic: { revenueBp: 12_000, costBp: 10_000, delayMonths: 0 },
        },
      }).success,
    ).toBe(false)
  })
})
