import { teamModuleToggleSchema } from '../../../../../shared/schemas'
import { setTeamModule } from '../../../../services/team-modules'

/** Switches a module on or off for one founding team (M15). */
export default defineApiHandler(
  { access: 'core.teamModule.manage' },
  async ({ event, ctx, db }) => {
    const { enabled } = await parseBody(event, teamModuleToggleSchema)
    const moduleId = getRouterParam(event, 'moduleId') ?? ''
    return setTeamModule(db, ctx, useModuleDefinitions(), uuidParam(event, 'id'), moduleId, enabled)
  },
)
