import type { PlatformOrganizationDto } from '../../../../shared/schemas'
import { listOrganizations } from '../../../services/organizations'

export default definePlatformHandler({}, ({ actor }): Promise<PlatformOrganizationDto[]> =>
  listOrganizations(useDb(), actor),
)
