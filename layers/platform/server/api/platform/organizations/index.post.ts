import { useEnv } from '../../../../../core/server/env'
import type { OrganizationCreatedDto } from '../../../../shared/schemas'
import { organizationCreateSchema } from '../../../../shared/schemas'
import { createOrganization } from '../../../services/organizations'

/**
 * Creates an organization and invites its first admin. The e-mail goes out
 * after the commit; without a mail server the link is passed on manually.
 */
export default definePlatformHandler(
  {},
  async ({ event, actor }): Promise<OrganizationCreatedDto> => {
    const input = await parseBody(event, organizationCreateSchema)
    const created = await createOrganization(useDb(), actor, input, { appUrl: useEnv().APP_URL })
    const mailSent = await deliverInvitation(
      { organizationName: created.organization.name, inviterName: actor.name },
      created.invitation,
    )
    logger.info('platform.organization.created', { organizationId: created.organization.id })
    setResponseStatus(event, 201)
    return { organization: created.organization, invitationLink: created.invitation.link, mailSent }
  },
)
