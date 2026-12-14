import coreDe from '../../../core/i18n/locales/de.json'
import coreEn from '../../../core/i18n/locales/en.json'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { fill } from '../../../core/shared/text'
import type { Role } from '../../../core/shared/policy'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { INVITATION_VALID_DAYS } from '../../shared/invitations'

const messages = localized({ de, en })
const coreMessages = localized({ de: coreDe, en: coreEn })

/**
 * Plain-text invitation e-mail in the language of the invitation (M7); the
 * texts live in the layer's language files (T9).
 */
export function buildInvitationMail(input: {
  to: string
  organizationName: string
  inviterName: string
  role: Role
  teamName: string | null
  link: string
  locale: Locale
}): { to: string; subject: string; text: string } {
  const texts = messages(input.locale).admin.mail.invitation
  const role = coreMessages(input.locale).core.roles[input.role]
  const lines = [
    texts.greeting,
    '',
    fill(texts.intro, { inviter: input.inviterName, organization: input.organizationName }),
    input.teamName
      ? fill(texts.roleInTeam, { role, team: input.teamName })
      : fill(texts.role, { role }),
    '',
    texts.link,
    input.link,
    '',
    fill(texts.validity, { days: INVITATION_VALID_DAYS }),
    texts.ignore,
  ]
  return {
    to: input.to,
    subject: fill(texts.subject, { organization: input.organizationName }),
    text: lines.join('\n'),
  }
}
