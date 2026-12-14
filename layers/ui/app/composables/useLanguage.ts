import type { Locale } from '#layers/core/shared/locale'
import { LOCALE_NAMES, LOCALE_TAGS, LOCALES } from '#layers/core/shared/locale'

/**
 * Current language of the interface and switching it (M7). Signed in, the
 * server saves the choice in the account (e-mails and the assistant follow
 * it); in any case it sets the language cookie for the sign-in pages.
 */
export function useLanguage() {
  const i18n = useI18n()
  const { session } = useSession()
  // Source of truth of the plugin `gp:locale` (core) – set before switching.
  const desired = useState<Locale>('gp:locale')

  const locale = computed(() => i18n.locale.value as Locale)

  /** Shows the interface in a language without saving a choice (e.g. after the session changed). */
  async function apply(next: Locale) {
    desired.value = next
    if (i18n.locale.value !== next) await i18n.setLocale(next)
  }

  /** The person's own choice: saved in the account (signed in) and the cookie. */
  async function change(next: Locale) {
    await $fetch('/api/account/locale', { method: 'PUT', body: { locale: next } })
    if (session.value) session.value = { ...session.value, locale: next }
    await apply(next)
  }

  return {
    locale,
    /** Language tag for `Intl` and `lang` attributes (`de-DE`, `en-GB`). */
    tag: computed(() => LOCALE_TAGS[locale.value] ?? LOCALE_TAGS.de),
    options: LOCALES.map((code) => ({ code, name: LOCALE_NAMES[code], tag: LOCALE_TAGS[code] })),
    change,
    apply,
  }
}
