import { commentUpdateSchema } from '../../../../shared/schemas'
import { setCommentResolved } from '../../../services/comments'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.comment.resolve' },
  async ({ event, ctx, db }) => {
    const { resolved } = await parseBody(event, commentUpdateSchema)
    return setCommentResolved(db, ctx, uuidParam(event, 'id'), resolved)
  },
)
