import type { z } from 'zod'
import { conflict } from '../../../core/shared/errors'
import { createCsv, CSV_MIME, csvAmount, csvText } from '../../../core/server/services/csv'
import type { DownloadFile } from '../../../core/server/services/download'
import type { Cell, Sheet } from '../../../core/server/services/xlsx'
import { createXlsx, XLSX_MIME } from '../../../core/server/services/xlsx'
import type { Locale } from '../../../core/shared/locale'
import { DEFAULT_LOCALE, LOCALE_TAGS, localized } from '../../../core/shared/locale'
import { fileSlug as slug, fill } from '../../../core/shared/text'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { describeLine } from '../../shared/describe'
import { financeFormatFor } from '../../shared/format'
import type { LineKind, PlanProjection, PlanYear, ScenarioKey } from '../../shared/plan'
import {
  LINE_KINDS,
  monthLabel,
  projectScenarios,
  SCENARIO_KEYS,
  scenarioParams,
} from '../../shared/plan'
import { calculatePrice } from '../../shared/pricing'
import { projectionInput } from '../../shared/projection'
import type { exportQuerySchema, FinanceTeamDto } from '../../shared/schemas'

/**
 * Export of a team's finances (G4): a workbook with an overview, one sheet
 * per scenario with the monthly values, the yearly sums, the lines with
 * their calculation and the price models – or one scenario as CSV. Built
 * from the same projection as the browser; texts and formats in the
 * language of the person exporting (M7). CSV keeps the German number format
 * (semicolon, decimal comma) in every language.
 */
const messages = localized({ de, en })
type FinanceTexts = ReturnType<typeof messages>['finance']

const money = (cents: number, bold = false): Cell => ({
  value: cents / 100,
  style: bold ? 'moneyBold' : 'money',
})
const bold = (value: string): Cell => ({ value, style: 'bold' })
const percent = (bp: number): Cell => ({ value: bp / 10_000, style: 'percent' })

const kindsPlural = (finance: FinanceTexts) => finance.kindsPlural as Record<LineKind, string>
const kinds = (finance: FinanceTexts) => finance.kinds as Record<LineKind, string>

/** `translate` for `describeLine`: keys below `finance.lines.describe`. */
const describeTranslate =
  (finance: FinanceTexts) =>
  (key: string, params: Record<string, string | number> = {}): string => {
    const value = key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        finance.lines.describe,
      )
    return typeof value === 'string' ? fill(value, params) : key
  }

/** `2027-03-15` → "15.03.2027" (German) or "15/03/2027" (English). */
function formatDay(day: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))
}

/** File name part from a team name: lowercase ASCII, umlauts spelled out. */
export const fileSlug = (name: string) => slug(name, 'team')

export type ExportFile = DownloadFile

interface ExportContext {
  data: FinanceTeamDto
  scenarios: Record<ScenarioKey, PlanProjection>
  exportedOn: string
  locale: Locale
  /** Texts of the finance module in the language of the export. */
  finance: FinanceTexts
}

function context(data: FinanceTeamDto, exportedOn: string, locale: Locale): ExportContext {
  const input = projectionInput(data)
  if (!input) throw new Error('Export needs a plan')
  return {
    data,
    scenarios: projectScenarios(input),
    exportedOn,
    locale,
    finance: messages(locale).finance,
  }
}

/** Rows of one scenario: lines per kind with sums, then result, cash flow and balance. */
function monthlyRows(
  projection: PlanProjection,
  finance: FinanceTexts,
): {
  header: string[]
  rows: Array<{ label: string; kind: string; values: number[]; total: number | null; sum: boolean }>
} {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const rows: Array<{
    label: string
    kind: string
    values: number[]
    total: number | null
    sum: boolean
  }> = []
  for (const kind of LINE_KINDS) {
    const lines = projection.lines.filter((line) => line.kind === kind)
    if (!lines.length) continue
    for (const line of lines) {
      rows.push({
        label: line.label,
        kind: kinds(finance)[kind],
        values: line.values,
        total: line.total,
        sum: false,
      })
    }
    const totals = projection.totals[kind]
    rows.push({
      label: fill(finance.plan.groupSum, { group: kindsPlural(finance)[kind] }),
      kind: '',
      values: totals,
      total: sum(totals),
      sum: true,
    })
  }
  for (const key of ['result', 'cashflow'] as const) {
    const values = projection.totals[key]
    rows.push({ label: finance.totals[key], kind: '', values, total: sum(values), sum: true })
  }
  rows.push({
    label: finance.totals.balance,
    kind: '',
    values: projection.totals.balance,
    total: null,
    sum: true,
  })
  return {
    header: [
      finance.plan.position,
      finance.lines.fields.kind,
      ...projection.months.map(monthLabel),
      finance.plan.yearTotal,
    ],
    rows,
  }
}

function overviewSheet({ data, scenarios, exportedOn, locale, finance }: ExportContext): Sheet {
  const plan = data.plan!
  const texts = finance.export
  const scenarioName = (key: ScenarioKey) => finance.scenarios.names[key]
  const header: Cell[] = [
    bold(texts.figure),
    ...SCENARIO_KEYS.map((key) => bold(scenarioName(key))),
  ]
  const row = (label: string, cell: (projection: PlanProjection, key: ScenarioKey) => Cell) => [
    label,
    ...SCENARIO_KEYS.map((key) => cell(scenarios[key], key)),
  ]
  const monthOf = (projection: PlanProjection, index: number | null) =>
    index === null ? finance.kpis.breakEvenNone : monthLabel(projection.months[index]!)
  const params = (key: ScenarioKey) => scenarioParams(plan.scenarios, key)
  return {
    name: texts.sheets.overview,
    columnWidths: [42, 20, 20, 20],
    rows: [
      [{ value: fill(texts.title, { team: data.team.name }), style: 'heading' }],
      [texts.exportedOn, formatDay(exportedOn, locale)],
      [texts.start, monthLabel(plan.startMonth)],
      [texts.horizon, fill(texts.horizonMonths, { months: plan.months })],
      [texts.opening, money(plan.openingBalanceCents)],
      [],
      [texts.note],
      [],
      header,
      row(finance.scenarios.fields.revenue, (_, key) => percent(params(key).revenueBp)),
      row(finance.scenarios.fields.cost, (_, key) => percent(params(key).costBp)),
      row(finance.scenarios.fields.delay, (_, key) => ({
        value: params(key).delayMonths,
        style: 'integer',
      })),
      row(finance.kpis.revenue, (p) => money(p.kpis.revenue)),
      row(finance.kpis.result, (p) => money(p.kpis.result)),
      row(finance.kpis.breakEven, (p) => monthOf(p, p.kpis.breakEvenMonth)),
      row(finance.kpis.capitalNeed, (p) => money(p.kpis.capitalNeed)),
      row(finance.scenarios.minBalance, (p) => money(p.kpis.minBalance)),
      row(texts.minBalanceMonth, (p) => monthOf(p, p.kpis.minBalanceMonth)),
      row(finance.scenarios.fundingGap, (p) => money(p.kpis.fundingGap)),
      row(finance.kpis.endBalance, (p) => money(p.kpis.endBalance)),
    ],
  }
}

function scenarioSheet(key: ScenarioKey, projection: PlanProjection, finance: FinanceTexts): Sheet {
  const { header, rows } = monthlyRows(projection, finance)
  return {
    name: finance.scenarios.names[key],
    freeze: { rows: 1, columns: 2 },
    columnWidths: [40, 14, ...projection.months.map(() => 13), 15],
    rows: [
      header.map(bold),
      ...rows.map((row) => [
        row.sum ? bold(row.label) : row.label,
        row.kind,
        ...row.values.map((value) => money(value, row.sum)),
        row.total === null ? null : money(row.total, true),
      ]),
    ],
  }
}

function yearsSheet({ scenarios, finance }: ExportContext): Sheet {
  const texts = finance.export
  const keys: Array<keyof PlanYear> = [
    'revenue',
    'cost',
    'result',
    'investment',
    'funding',
    'cashflow',
    'endBalance',
  ]
  const rows: Cell[][] = []
  for (const key of SCENARIO_KEYS) {
    const projection = scenarios[key]
    rows.push([{ value: finance.scenarios.names[key], style: 'heading' }])
    rows.push([
      bold(texts.figure),
      ...projection.years.map((year) =>
        bold(
          `${fill(finance.plan.yearN, { n: year.index + 1 })} (${monthLabel(year.fromMonth)}–${monthLabel(year.toMonth)})`,
        ),
      ),
    ])
    for (const field of keys) {
      rows.push([
        finance.totals[field as keyof typeof finance.totals],
        ...projection.years.map((year) => money(year[field] as number)),
      ])
    }
    rows.push([])
  }
  return { name: texts.sheets.years, columnWidths: [30, 26, 26, 26, 26, 26], rows }
}

function linesSheet({ data, scenarios, locale, finance }: ExportContext): Sheet {
  const months = scenarios.base.months
  const translate = describeTranslate(finance)
  const fmt = financeFormatFor(LOCALE_TAGS[locale])
  return {
    name: finance.export.sheets.lines,
    freeze: { rows: 1, columns: 0 },
    columnWidths: [16, 40, 60, 60],
    rows: [
      [
        bold(finance.lines.fields.kind),
        bold(finance.plan.position),
        bold(finance.lines.calculation),
        bold(finance.lines.fields.note),
      ],
      ...data.lines.map((line) => [
        kinds(finance)[line.kind],
        line.label,
        describeLine(line, months, data.priceModels, translate, fmt),
        line.note,
      ]),
    ],
  }
}

function pricesSheet({ data, finance }: ExportContext): Sheet {
  const texts = finance.export
  const f = finance.prices.figures
  const rows: Cell[][] = [
    [
      bold(finance.prices.fields.name),
      bold(finance.prices.fields.unit),
      bold(f.unitCost),
      bold(f.netPrice),
      bold(texts.vatRate),
      bold(f.grossPrice),
      bold(f.contribution),
      bold(f.margin),
      bold(f.markup),
      bold(texts.fixedCosts),
      bold(texts.breakEvenUnits),
      bold(finance.prices.assumptions),
    ],
  ]
  for (const model of data.priceModels) {
    const calc = calculatePrice(model)
    rows.push([
      model.name,
      model.unit,
      money(calc.unitCostCents),
      money(calc.netPriceCents),
      percent(model.vatBp),
      money(calc.grossPriceCents),
      money(calc.contributionCents),
      calc.marginBp === null ? null : percent(calc.marginBp),
      calc.markupBp === null ? null : percent(calc.markupBp),
      model.fixedCostsCents === null ? null : money(model.fixedCostsCents),
      calc.breakEvenUnits === null ? null : { value: calc.breakEvenUnits, style: 'integer' },
      model.assumptions.join('; '),
    ])
  }
  rows.push(
    [],
    [bold(texts.costItems)],
    [
      bold(finance.prices.fields.name),
      bold(finance.prices.fields.costLabel),
      bold(finance.prices.costPerUnit),
    ],
  )
  for (const model of data.priceModels) {
    for (const item of model.costItems) rows.push([model.name, item.label, money(item.amountCents)])
  }
  return {
    name: texts.sheets.prices,
    freeze: { rows: 1, columns: 1 },
    columnWidths: [36, 18, 16, 14, 14, 14, 16, 14, 14, 18, 18, 60],
    rows,
  }
}

export function buildWorkbook(
  data: FinanceTeamDto,
  exportedOn: string,
  locale: Locale = DEFAULT_LOCALE,
): ExportFile {
  const ctx = context(data, exportedOn, locale)
  const sheets: Sheet[] = [
    overviewSheet(ctx),
    ...SCENARIO_KEYS.map((key) => scenarioSheet(key, ctx.scenarios[key], ctx.finance)),
    yearsSheet(ctx),
    linesSheet(ctx),
  ]
  if (data.priceModels.length) sheets.push(pricesSheet(ctx))
  return {
    body: createXlsx(sheets),
    mime: XLSX_MIME,
    fileName: `${ctx.finance.export.filePrefix}-${fileSlug(data.team.name)}-${exportedOn}.xlsx`,
  }
}

// --- CSV ------------------------------------------------------------------------

/** One scenario as CSV: semicolons, decimal comma, UTF-8 with BOM, CRLF (opens in Excel). */
export function buildCsv(
  data: FinanceTeamDto,
  scenario: ScenarioKey,
  exportedOn: string,
  locale: Locale = DEFAULT_LOCALE,
): ExportFile {
  const ctx = context(data, exportedOn, locale)
  const { finance } = ctx
  const { header, rows } = monthlyRows(ctx.scenarios[scenario], finance)
  const lines = [
    header.map(csvText),
    ...rows.map((row) => [
      csvText(row.label),
      csvText(row.kind),
      ...row.values.map(csvAmount),
      row.total === null ? '' : csvAmount(row.total),
    ]),
  ]
  return {
    body: createCsv(lines),
    mime: CSV_MIME,
    fileName: `${finance.export.filePrefix}-${fileSlug(data.team.name)}-${fileSlug(finance.scenarios.names[scenario])}-${exportedOn}.csv`,
  }
}

/** The file for an export request; a team without plan has nothing to export (409). */
export function exportFile(
  data: FinanceTeamDto,
  query: z.output<typeof exportQuerySchema>,
  exportedOn: string,
  locale: Locale = DEFAULT_LOCALE,
): ExportFile {
  if (!data.plan) throw conflict('finance_plan_missing_export')
  return query.format === 'csv'
    ? buildCsv(data, query.scenario, exportedOn, locale)
    : buildWorkbook(data, exportedOn, locale)
}
