import messages from '../../i18n/locales/de.json'
import { fill } from '../../shared/text'

const texts = messages.core.mail

/** How long a password reset link stays valid (seconds). */
export const PASSWORD_RESET_VALID_SECONDS = 60 * 60

/**
 * Plain-text e-mail with the link to choose a new password. The texts live in
 * the core's de.json like every other text (T9).
 */
export function buildPasswordResetMail(input: { to: string; name: string; link: string }): {
  to: string
  subject: string
  text: string
} {
  const reset = texts.passwordReset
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
