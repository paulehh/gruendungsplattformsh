import { getBoard } from '../../services/teams'

/** Kanban board: support phases with their teams in board order. */
export default defineApiHandler({ module: 'crm', access: 'crm.board.read' }, ({ ctx, db }) =>
  getBoard(db, ctx),
)
