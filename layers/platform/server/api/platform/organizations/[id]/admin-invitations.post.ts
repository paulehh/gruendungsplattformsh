import { useEnv } from '../../../../../../core/server/env'
import type { AdminInvitedDto } from '../../../../../shared/schemas'
import { adminInvitationSchema } from '../../../../../shared/schemas'
import { inviteOrganizationAdmin } from '../../../../services/organizations'

/** Invites an admin into an organization, e.g. after the last one left. */
export default definePlatformHandler({}, async ({ event, actor }): Promise<AdminInvitedDto> => {
  const id = uuidParam(event, 'id')
  const { email } = await parseBody(event, adminInvitationSchema)
  const { organizationName, invitation } = await inviteOrganizationAdmin(
    useDb(),
    actor,
    id,
    email,
    {
      appUrl: useEnv().APP_URL,
    },
  )
  const mailSent = await deliverInvitation(
    { organizationName, inviterName: actor.name },
    invitation,
  )
  setResponseStatus(event, 201)
  return { invitationLink: invitation.link, mailSent }
})
