/**
 * Languages of the user interface (M7). German is the reference: every text
 * exists in the layer's de.json first, `pnpm i18n:check` compares the other
 * files with it. Contents of an organization (team names, notes, the
 * readiness model …) are never translated.
 */
export const LOCALES = ['de', 'en'] as const
export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'de'

/** Language tags for `Intl` and `<html lang>`: British English keeps day-month order and 24 h. */
export const LOCALE_TAGS: Record<Locale, string> = { de: 'de-DE', en: 'en-GB' }

/** Name of each language in itself – shown in the language switcher. */
export const LOCALE_NAMES: Record<Locale, string> = { de: 'Deutsch', en: 'English' }

/** Language before sign-in or after a switch while signed out (functional cookie). */
export const LOCALE_COOKIE = 'gp_locale'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** A person's language: their own choice if valid, else the organization's default, else German. */
export function resolveLocale(own: unknown, organizationDefault?: unknown): Locale {
  if (isLocale(own)) return own
  return isLocale(organizationDefault) ? organizationDefault : DEFAULT_LOCALE
}

/**
 * Picks the best supported language from an `Accept-Language` header or the
 * browser's `navigator.languages` (`en-US,en;q=0.9,de;q=0.8` → `en`).
 */
export function negotiateLocale(
  accepted: string | readonly string[] | null | undefined,
  fallback: Locale = DEFAULT_LOCALE,
): Locale {
  const ranges =
    typeof accepted === 'string'
      ? accepted
          .split(',')
          .map((part, index) => {
            const [tag = '', ...params] = part.trim().split(';')
            const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
            const quality = q ? Number(q.slice(2)) : 1
            return { tag, quality: Number.isFinite(quality) ? quality : 0, index }
          })
          .filter((range) => range.tag && range.quality > 0)
          .sort((a, b) => b.quality - a.quality || a.index - b.index)
          .map((range) => range.tag)
      : [...(accepted ?? [])]
  for (const tag of ranges) {
    const base = tag.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return fallback
}

/**
 * Texts of a layer for code outside the browser (e-mails, calendar, exports):
 * `const texts = localized({ de, en })` with both JSON files imported, then
 * `texts(ctx.locale).crm.digest.subject`. Unknown languages fall back to German.
 */
export function localized<T>(byLocale: Record<Locale, T>) {
  return (locale: Locale | null | undefined): T => byLocale[isLocale(locale) ? locale : 'de']
}
