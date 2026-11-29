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
const currencyFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const integerFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
const countFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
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
    /** Whole number with thousands separator: 1234 → "1.234". */
    count: (value: number) => countFormat.format(value),
    /** Amount in euros: "1.250,00 €". Accepts decimal strings from the API. */
    currency: (value: number | string) => currencyFormat.format(Number(value)),
    /** File size: "820 KB", "4,2 MB". */
    fileSize: (bytes: number) =>
      bytes < 1024 * 1024
        ? `${integerFormat.format(Math.max(1, Math.round(bytes / 1024)))} KB`
        : `${integerFormat.format(bytes / (1024 * 1024))} MB`,
    /** Today as `YYYY-MM-DD` in the platform time zone. */
    today: () => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(new Date()),
  }
}
