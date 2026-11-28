import { getTeamReadiness } from '../../../../services/rounds'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  ({ event, ctx, db }) => getTeamReadiness(db, ctx, uuidParam(event, 'teamId')),
)
