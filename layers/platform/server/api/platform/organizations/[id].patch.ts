import { organizationRenameSchema } from '../../../../shared/schemas'
import { renameOrganization } from '../../../services/organizations'

export default definePlatformHandler({}, async ({ event, actor }) => {
  const id = uuidParam(event, 'id')
  const { name } = await parseBody(event, organizationRenameSchema)
  await renameOrganization(useDb(), actor, id, name)
  setResponseStatus(event, 204)
  return null
})
