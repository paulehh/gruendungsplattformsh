import { BP_PER_PERCENT } from './money'

/**
 * Formats of the finance module: cents, basis points and plan months, in the
 * language of the interface (M7: `de-DE` or `en-GB`). Pure Intl – the browser
 * and the export format the same way.
 */
function createFinanceFormat(tag: string) {
  const euro = new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR' })
  const euroWhole = new Intl.NumberFormat(tag, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })
  const percent = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 })
  // German writes "35,5 %", English "35.5%".
  const percentSign = tag.startsWith('de') ? ' %' : '%'
  const units = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 })
  const monthShort = new Intl.DateTimeFormat(tag, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const monthLong = new Intl.DateTimeFormat(tag, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const toDate = (monthKey: string) => new Date(`${monthKey}-01T00:00:00Z`)

  return {
    /** 125050 → "1.250,50 €". */
    cents: (value: number) => euro.format(value / 100),
    /** 125050 → "1.251 €" – for tables and axes. */
    euros: (value: number) => euroWhole.format(Math.round(value / 100)),
    /** 3550 → "35,5 %" (German) or "35.5%" (English). */
    percent: (bp: number) => `${percent.format(bp / BP_PER_PERCENT)}${percentSign}`,
    units: (value: number) => units.format(value),
    /** `2027-04` → "Apr. 2027". */
    month: (monthKey: string) => monthShort.format(toDate(monthKey)),
    /** `2027-04` → "April 2027". */
    monthLong: (monthKey: string) => monthLong.format(toDate(monthKey)),
  }
}

export type FinanceFormat = ReturnType<typeof createFinanceFormat>

const cache = new Map<string, FinanceFormat>()

/** Finance formats of a language tag (`de-DE`, `en-GB`), created once. */
export function financeFormatFor(tag: string): FinanceFormat {
  let format = cache.get(tag)
  if (!format) {
    format = createFinanceFormat(tag)
    cache.set(tag, format)
  }
  return format
}

/** German formats – the reference for tests. */
export const financeFormat = financeFormatFor('de-DE')
