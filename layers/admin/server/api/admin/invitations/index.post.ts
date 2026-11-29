import { useEnv } from '../../../../../core/server/env'
import type { InvitationCreatedDto } from '../../../../shared/schemas'
import { invitationCreateSchema } from '../../../../shared/schemas'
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
    const created = await withTenant(ctx.scope, (db) =>
      createInvitation(db, ctx, input, { appUrl: useEnv().APP_URL }),
    )
    const mailSent = await deliverInvitation(
      { organizationName: ctx.organization.name, inviterName: ctx.user.name },
      created,
    )
    setResponseStatus(event, 201)
    return { invitation: created.invitation, link: created.link, mailSent }
  },
)
