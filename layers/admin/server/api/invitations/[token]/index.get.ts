import { getInvitationInfo } from '../../../services/invitations'

/** Public: what an invitation link is for. 404 `invitation_invalid` otherwise. */
export default defineAdminPublicHandler({ rateKey: 'invitation-info', limit: 30 }, (event) =>
  getInvitationInfo(useDb(), getRouterParam(event, 'token') ?? ''),
)
