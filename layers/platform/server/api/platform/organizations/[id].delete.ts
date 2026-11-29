import type { OrganizationDeletedDto } from '../../../../shared/schemas'
import { organizationDeleteSchema } from '../../../../shared/schemas'
import { deleteOrganization } from '../../../services/organizations'

/**
 * Deletes an organization with all data. Its files are removed after the
 * commit; a file storage error is logged and does not undo the deletion.
 */
export default definePlatformHandler(
  {},
  async ({ event, actor }): Promise<OrganizationDeletedDto> => {
    const id = uuidParam(event, 'id')
    const { confirmName } = await parseBody(event, organizationDeleteSchema)
    const result = await deleteOrganization(useDb(), actor, id, confirmName)
    const files = await deleteOrganizationFiles(id).catch(() => {
      logger.warn('platform.organization.files_not_deleted', { organizationId: id })
      return 0
    })
    logger.info('platform.organization.deleted', { organizationId: id, ...result, files })
    return { accountsDeleted: result.accountsDeleted }
  },
)
