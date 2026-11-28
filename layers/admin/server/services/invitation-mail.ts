import type { Role } from '../../../core/shared/policy'
import { INVITATION_VALID_DAYS } from '../../shared/invitations'

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator:in',
  advisor: 'Gründungsberater:in',
  founder: 'Gründer:in',
}

/**
 * Plain-text invitation e-mail. Kept in one place so the wording can move to
 * proper mail templates later (see README → offene Punkte).
 */
export function buildInvitationMail(input: {
  to: string
  organizationName: string
  inviterName: string
  role: Role
  teamName: string | null
  link: string
}): { to: string; subject: string; text: string } {
  const lines = [
    'Guten Tag,',
    '',
    `${input.inviterName} lädt Sie ein, die Gründungsplattform von „${input.organizationName}“ zu nutzen.`,
    `Ihre Rolle: ${ROLE_LABELS[input.role]}${input.teamName ? ` im Team „${input.teamName}“` : ''}`,
    '',
    'Über diesen Link richten Sie Ihren Zugang ein:',
    input.link,
    '',
    `Der Link ist ${INVITATION_VALID_DAYS} Tage gültig und kann nur einmal verwendet werden.`,
    'Wenn Sie diese Einladung nicht erwartet haben, können Sie diese E-Mail ignorieren.',
  ]
  return {
    to: input.to,
    subject: `Einladung zur Gründungsplattform – ${input.organizationName}`,
    text: lines.join('\n'),
  }
}
