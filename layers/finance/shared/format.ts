import { BP_PER_PERCENT } from './money'

/**
 * Formats of the finance module: cents, basis points and plan months, in
 * German. Pure Intl – the browser and the export format the same way.
 */
const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const euroWhole = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const percent = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })
const units = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
const monthShort = new Intl.DateTimeFormat('de-DE', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const monthLong = new Intl.DateTimeFormat('de-DE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const toDate = (monthKey: string) => new Date(`${monthKey}-01T00:00:00Z`)

export const financeFormat = {
  /** 125050 → "1.250,50 €". */
  cents: (value: number) => euro.format(value / 100),
  /** 125050 → "1.251 €" – for tables and axes. */
  euros: (value: number) => euroWhole.format(Math.round(value / 100)),
  /** 3550 → "35,5 %". */
  percent: (bp: number) => `${percent.format(bp / BP_PER_PERCENT)} %`,
  units: (value: number) => units.format(value),
  /** `2027-04` → "Apr. 2027". */
  month: (monthKey: string) => monthShort.format(toDate(monthKey)),
  /** `2027-04` → "April 2027". */
  monthLong: (monthKey: string) => monthLong.format(toDate(monthKey)),
}
