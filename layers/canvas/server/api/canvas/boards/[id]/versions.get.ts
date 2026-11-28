import { listVersions } from '../../../../services/versions'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.read' },
  ({ event, ctx, db }) => listVersions(db, ctx, uuidParam(event, 'id')),
)
