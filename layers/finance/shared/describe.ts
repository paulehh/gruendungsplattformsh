import type { LineSource } from './plan'

/**
 * Human description of how a line's monthly values come about, e.g.
 * "1.500,00 € monatlich, ab Feb. 2027, +3 % pro Jahr". Shared by the
 * browser (vue-i18n) and the export (texts from the language files): the
 * caller passes a `translate` function for keys below `finance.lines.describe`.
 */
export type Translate = (key: string, params?: Record<string, string | number>) => string

export interface DescribeFormat {
  cents: (value: number) => string
  percent: (bp: number) => string
  units: (value: number) => string
  month: (monthKey: string) => string
}

export function describeLine(
  line: { source: LineSource; priceModelId: string | null },
  months: string[],
  priceModels: ReadonlyArray<{ id: string; name: string; unit: string }>,
  translate: Translate,
  fmt: DescribeFormat,
): string {
  const growth = (source: { growthBp: number; growthPer: 'month' | 'year' }) =>
    source.growthBp
      ? translate(`growth.${source.growthPer}`, {
          rate: `${source.growthBp > 0 ? '+' : ''}${fmt.percent(source.growthBp)}`,
        })
      : ''
  const range = (source: { from: number; to: number | null }) => {
    const from = months[source.from]
    const to = source.to === null ? undefined : months[source.to]
    if (!from) return ''
    return to
      ? translate('fromTo', { from: fmt.month(from), to: fmt.month(to) })
      : translate('from', { from: fmt.month(from) })
  }
  const join = (parts: string[]) => parts.filter(Boolean).join(', ')

  const { source } = line
  switch (source.type) {
    case 'recurring':
      return join([
        translate(`recurring.${source.interval}`, { amount: fmt.cents(source.amountCents) }),
        range(source),
        growth(source),
      ])
    case 'once':
      return translate('once', {
        amount: fmt.cents(source.amountCents),
        month: months[source.month] ? fmt.month(months[source.month]!) : '–',
      })
    case 'manual':
      return translate('manual')
    case 'units': {
      const model = priceModels.find((entry) => entry.id === line.priceModelId)
      return join([
        translate('units', { units: fmt.units(source.units), model: model?.name ?? '–' }),
        range(source),
        growth(source),
      ])
    }
  }
}
