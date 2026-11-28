import { listComments } from '../../../../services/comments'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.comment.read' },
  ({ event, ctx, db }) => listComments(db, ctx, uuidParam(event, 'id')),
)
