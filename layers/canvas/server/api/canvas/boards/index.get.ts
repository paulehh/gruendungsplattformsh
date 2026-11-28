import { listBoards } from '../../../services/boards'

export default defineApiHandler({ module: 'canvas', access: 'canvas.board.read' }, ({ ctx, db }) =>
  listBoards(db, ctx),
)
