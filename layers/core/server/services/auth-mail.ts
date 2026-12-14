import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { Locale } from '../../shared/locale'
import { localized } from '../../shared/locale'
import { fill } from '../../shared/text'

const messages = localized({ de, en })

/** How long a password reset link stays valid (seconds). */
export const PASSWORD_RESET_VALID_SECONDS = 60 * 60

/**
 * Plain-text e-mail with the link to choose a new password, in the language
 * of the recipient (M7). The texts live in the core's language files (T9).
 */
export function buildPasswordResetMail(input: {
  to: string
  name: string
  link: string
  locale: Locale
}): {
  to: string
  subject: string
  text: string
} {
  const reset = messages(input.locale).core.mail.passwordReset
  const lines = [
    fill(reset.greeting, { name: input.name }),
    '',
    reset.intro,
    input.link,
    '',
    reset.validity,
    reset.ignore,
  ]
  return { to: input.to, subject: reset.subject, text: lines.join('\n') }
}
