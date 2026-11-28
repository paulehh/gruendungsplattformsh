import { moduleToggleSchema } from '../../../../shared/schemas'
import { setModuleEnabled } from '../../../services/modules'

export default defineApiHandler(
  { module: 'admin', access: 'admin.module.manage' },
  async ({ event, ctx, db }) => {
    const { enabled } = await parseBody(event, moduleToggleSchema)
    const moduleId = getRouterParam(event, 'id') ?? ''
    return setModuleEnabled(db, ctx, useModuleDefinitions(), moduleId, enabled)
  },
)
