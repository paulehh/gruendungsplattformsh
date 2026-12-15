import { listTeamLinks } from '../../../../services/links'

/** Links to files of the team (N1). */
export default defineApiHandler({ access: 'core.team.read' }, ({ event, ctx, db }) =>
  listTeamLinks(db, ctx, uuidParam(event, 'id')),
)
