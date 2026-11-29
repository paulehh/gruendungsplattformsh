import { useEnv } from '../../../../../../core/server/env'
import type { InvitationCreatedDto } from '../../../../../shared/schemas'
import { resendInvitation } from '../../../../services/invitations'

/** Sends an open or expired invitation again with a new link (I9). */
export default defineContextHandler(
  { module: 'admin', access: 'admin.invitation.manage' },
  async ({ event, ctx }): Promise<InvitationCreatedDto> => {
    const id = uuidParam(event, 'id')
    const created = await withTenant(ctx.scope, (db) =>
      resendInvitation(db, ctx, id, { appUrl: useEnv().APP_URL }),
    )
    const mailSent = await deliverInvitation(ctx, created)
    return { invitation: created.invitation, link: created.link, mailSent }
  },
)
