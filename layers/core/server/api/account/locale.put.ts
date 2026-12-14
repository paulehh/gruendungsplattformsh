import { LOCALE_COOKIE } from '../../../shared/locale'
import { accountLocaleSchema } from '../../../shared/schemas'
import { useEnv } from '../../env'
import { saveOwnLocale } from '../../services/account'

/**
 * Switches the language (M7). Signed in – also without a membership, as a
 * platform operator – the choice is saved in the account; the cookie keeps
 * it for the sign-in pages, also after signing out.
 */
export default defineEventHandler(async (event) => {
  try {
    const { locale } = await parseBody(event, accountLocaleSchema)
    const session = await useAuth().api.getSession({ headers: event.headers })
    if (session) {
      await saveOwnLocale(useDb(), session.user.id, locale)
      logger.info('account.locale_changed', { userId: session.user.id, locale })
    }
    setCookie(event, LOCALE_COOKIE, locale, {
      sameSite: 'lax',
      secure: useEnv().APP_URL.startsWith('https://'),
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    })
    return { locale, saved: Boolean(session) }
  } catch (error) {
    throw toHttpError(error)
  }
})
