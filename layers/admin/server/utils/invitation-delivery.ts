import { useEnv } from '../../../core/server/env'
import type { CreatedInvitation } from '../services/invitations'
import { buildInvitationMail } from '../services/invitation-mail'

/**
 * Sends the invitation e-mail after the transaction committed. `false` when
 * no mail server is configured or sending failed – the invitation still
 * exists and the admin passes the link on manually.
 */
export async function deliverInvitation(
  sender: { organizationName: string; inviterName: string },
  created: CreatedInvitation,
): Promise<boolean> {
  try {
    await sendMail(
      buildInvitationMail({
        to: created.invitation.email,
        organizationName: sender.organizationName,
        inviterName: sender.inviterName,
        role: created.invitation.role,
        teamName: created.invitation.teamName,
        link: created.link,
        locale: created.invitation.locale,
      }),
    )
    return Boolean(useEnv().SMTP_HOST)
  } catch {
    logger.warn('admin.invitation.mail_failed', { invitationId: created.invitation.id })
    return false
  }
}
