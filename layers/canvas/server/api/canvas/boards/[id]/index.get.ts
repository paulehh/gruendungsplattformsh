import { getBoard } from '../../../../services/boards'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.read' },
  ({ event, ctx, db }) => getBoard(db, ctx, uuidParam(event, 'id')),
)
