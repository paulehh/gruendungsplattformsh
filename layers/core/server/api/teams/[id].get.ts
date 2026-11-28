import { getTeam } from '../../services/teams'

export default defineApiHandler({ access: 'core.team.read' }, ({ event, ctx, db }) =>
  getTeam(db, ctx, uuidParam(event, 'id')),
)
