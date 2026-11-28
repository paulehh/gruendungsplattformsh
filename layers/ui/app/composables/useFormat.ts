/** Locale-aware formatting. Fixed time zone so SSR and client render the same. */
const TIME_ZONE = 'Europe/Berlin'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: TIME_ZONE })
const dateOnlyFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' })
const dateTimeFormat = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
})
const decimalFormat = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const timeFormat = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone: TIME_ZONE })

export function useFormat() {
  return {
    /** Timestamp → "27.11.2026". */
    date: (value: string | Date) => dateFormat.format(new Date(value)),
    /** Calendar date (`YYYY-MM-DD`) → "27.11.2026", independent of time zones. */
    day: (value: string) => dateOnlyFormat.format(new Date(`${value}T00:00:00Z`)),
    dateTime: (value: string | Date) => dateTimeFormat.format(new Date(value)),
    time: (value: string | Date) => timeFormat.format(new Date(value)),
    /** Number with one decimal place: 4.2 → "4,2". */
    decimal: (value: number) => decimalFormat.format(value),
    /** Today as `YYYY-MM-DD` in the platform time zone. */
    today: () => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(new Date()),
  }
}
