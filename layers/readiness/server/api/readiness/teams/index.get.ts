import { listTeamStatuses } from '../../../services/rounds'

/** Readiness status of every team the caller may see. */
export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  ({ ctx, db }) => listTeamStatuses(db, ctx),
)
