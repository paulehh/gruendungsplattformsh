import { getTeamCanvas } from '../../../../services/boards'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.read' },
  ({ event, ctx, db }) => getTeamCanvas(db, ctx, uuidParam(event, 'teamId')),
)
