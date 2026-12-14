import type { Locale } from '#layers/core/shared/locale'
import { isLocale, LOCALE_COOKIE, negotiateLocale } from '#layers/core/shared/locale'

/**
 * Language of the interface (M7): the session's language (own choice, else
 * the organization's default); before sign-in the language cookie, else the
 * browser's language. Decided once during SSR and carried to the client in
 * the payload, so both render the same texts.
 */
export default defineNuxtPlugin({
  name: 'gp:locale',
  enforce: 'pre',
  dependsOn: ['gp:session'],
  setup(nuxtApp) {
    const { session } = useSession()
    const cookie = useCookie<string | null>(LOCALE_COOKIE)
    const initial = useState<Locale>('gp:locale', () => {
      if (session.value) return session.value.locale
      if (isLocale(cookie.value)) return cookie.value
      return import.meta.server
        ? negotiateLocale(useRequestHeaders(['accept-language'])['accept-language'])
        : negotiateLocale(navigator.languages)
    })

    nuxtApp.hook('i18n:beforeLocaleSwitch', (data) => {
      if (data.initialSetup) data.newLocale = initial.value
    })

    // After signing in (or switching the organization) the session decides.
    if (import.meta.client) {
      watch(
        () => session.value?.locale,
        async (locale) => {
          const i18n = nuxtApp.$i18n
          if (locale && locale !== i18n.locale.value) await i18n.setLocale(locale)
        },
      )
    }
  },
})
