import type { Locale } from '#layers/core/shared/locale'
import { LOCALE_TAGS } from '#layers/core/shared/locale'

/** Locale-aware formatting. Fixed time zone so SSR and client render the same. */
const TIME_ZONE = 'Europe/Berlin'

function createFormatters(tag: string) {
  return {
    date: new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: TIME_ZONE }),
    dateOnly: new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: 'UTC' }),
    dateTime: new Intl.DateTimeFormat(tag, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: TIME_ZONE,
    }),
    time: new Intl.DateTimeFormat(tag, { timeStyle: 'short', timeZone: TIME_ZONE }),
    decimal: new Intl.NumberFormat(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    currency: new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR' }),
    integer: new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }),
    count: new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }),
  }
}

const cache = new Map<string, ReturnType<typeof createFormatters>>()

/** Formatters of a language tag, created once (M7: German or British English). */
function formattersFor(tag: string) {
  let formatters = cache.get(tag)
  if (!formatters) {
    formatters = createFormatters(tag)
    cache.set(tag, formatters)
  }
  return formatters
}

export function useFormat() {
  const { locale } = useI18n()
  // Read on every call, so templates re-render when the language changes.
  const f = () => formattersFor(LOCALE_TAGS[locale.value as Locale] ?? LOCALE_TAGS.de)
  return {
    /** Timestamp → "27.11.2026" (German) or "27 Nov 2026" (English). */
    date: (value: string | Date) => f().date.format(new Date(value)),
    /** Calendar date (`YYYY-MM-DD`) → "27.11.2026", independent of time zones. */
    day: (value: string) => f().dateOnly.format(new Date(`${value}T00:00:00Z`)),
    dateTime: (value: string | Date) => f().dateTime.format(new Date(value)),
    time: (value: string | Date) => f().time.format(new Date(value)),
    /** Number with one decimal place: 4.2 → "4,2". */
    decimal: (value: number) => f().decimal.format(value),
    /** Whole number with thousands separator: 1234 → "1.234". */
    count: (value: number) => f().count.format(value),
    /** Amount in euros: "1.250,00 €". Accepts decimal strings from the API. */
    currency: (value: number | string) => f().currency.format(Number(value)),
    /** File size: "820 KB", "4,2 MB". */
    fileSize: (bytes: number) =>
      bytes < 1024 * 1024
        ? `${f().integer.format(Math.max(1, Math.round(bytes / 1024)))} KB`
        : `${f().integer.format(bytes / (1024 * 1024))} MB`,
    /** Today as `YYYY-MM-DD` in the platform time zone. */
    today: () => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(new Date()),
    /** Language tag of the interface, for own `Intl` formats (`de-DE`, `en-GB`). */
    tag: () => LOCALE_TAGS[locale.value as Locale] ?? LOCALE_TAGS.de,
  }
}
