import { useEnv } from '../../../../../core/server/env'
import type { InvitationCreatedDto } from '../../../../shared/schemas'
import { invitationCreateSchema } from '../../../../shared/schemas'
import { buildInvitationMail } from '../../../services/invitation-mail'
import { createInvitation } from '../../../services/invitations'

/**
 * Creates an invitation and e-mails the link. The mail is sent after the
 * transaction committed; if it fails the invitation still exists and the
 * link in the response can be passed on manually.
 */
export default defineContextHandler(
  { module: 'admin', access: 'admin.invitation.manage' },
  async ({ event, ctx }): Promise<InvitationCreatedDto> => {
    const input = await parseBody(event, invitationCreateSchema)
    const env = useEnv()
    const created = await withTenant(ctx.scope, (db) =>
      createInvitation(db, ctx, input, { appUrl: env.APP_URL }),
    )

    let mailSent = false
    try {
      await sendMail(
        buildInvitationMail({
          to: created.invitation.email,
          organizationName: ctx.organization.name,
          inviterName: ctx.user.name,
          role: created.invitation.role,
          teamName: created.invitation.teamName,
          link: created.link,
        }),
      )
      mailSent = Boolean(env.SMTP_HOST)
    } catch {
      logger.warn('admin.invitation.mail_failed', { invitationId: created.invitation.id })
    }

    setResponseStatus(event, 201)
    return { invitation: created.invitation, link: created.link, mailSent }
  },
)
