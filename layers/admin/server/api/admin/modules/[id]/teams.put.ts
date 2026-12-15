import { setModuleForAllTeams } from '../../../../../../core/server/services/team-modules'
import { moduleToggleSchema } from '../../../../../shared/schemas'

/** Switches a module on or off for every team that is not archived (M15). */
export default defineApiHandler(
  { module: 'admin', access: 'admin.module.manage' },
  async ({ event, ctx, db }) => {
    const { enabled } = await parseBody(event, moduleToggleSchema)
    const moduleId = getRouterParam(event, 'id') ?? ''
    return setModuleForAllTeams(db, ctx, useModuleDefinitions(), moduleId, enabled)
  },
)
