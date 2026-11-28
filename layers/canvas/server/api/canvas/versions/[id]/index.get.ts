import { getVersion } from '../../../../services/versions'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.read' },
  ({ event, ctx, db }) => getVersion(db, ctx, uuidParam(event, 'id')),
)
