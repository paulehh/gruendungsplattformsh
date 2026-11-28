import { getMeta } from '../../services/teams'

/** Phases, universities and advisors for selects and filters. */
export default defineApiHandler({ module: 'crm', access: 'crm.board.read' }, ({ ctx, db }) =>
  getMeta(db, ctx),
)
