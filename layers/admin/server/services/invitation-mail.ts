import coreMessages from '../../../core/i18n/locales/de.json'
import { fill } from '../../../core/shared/text'
import type { Role } from '../../../core/shared/policy'
import messages from '../../i18n/locales/de.json'
import { INVITATION_VALID_DAYS } from '../../shared/invitations'

const texts = messages.admin.mail.invitation

/** Plain-text invitation e-mail; the texts live in the layer's de.json (T9). */
export function buildInvitationMail(input: {
  to: string
  organizationName: string
  inviterName: string
  role: Role
  teamName: string | null
  link: string
}): { to: string; subject: string; text: string } {
  const role = coreMessages.core.roles[input.role]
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
