import { invitationAcceptSchema } from '../../../../shared/schemas'
import { acceptInvitation } from '../../../services/invitations'

/** Public: accept an invitation (creates the account if it does not exist). */
export default defineAdminPublicHandler(
  { rateKey: 'invitation-accept', limit: 10 },
  async (event) => {
    const input = invitationAcceptSchema.parse(await readBody(event))
    const accepted = await acceptInvitation(useDb(), getRouterParam(event, 'token') ?? '', input)
    logger.info('admin.invitation.accepted', {
      organizationId: accepted.organizationId,
      userCreated: accepted.userCreated,
    })
    return { email: accepted.email, userCreated: accepted.userCreated }
  },
)
