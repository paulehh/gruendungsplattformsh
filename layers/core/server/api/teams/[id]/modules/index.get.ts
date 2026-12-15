import { listTeamModules } from '../../../../services/team-modules'

/** Modules that can be switched for this team, with their state (M15). */
export default defineApiHandler({ access: 'core.teamModule.manage' }, ({ event, ctx, db }) =>
  listTeamModules(db, ctx, useModuleDefinitions(), uuidParam(event, 'id')),
)
