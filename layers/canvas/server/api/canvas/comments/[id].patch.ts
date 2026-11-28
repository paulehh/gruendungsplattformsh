import { commentUpdateSchema } from '../../../../shared/schemas'
import { setCommentResolved } from '../../../services/comments'
import { liveDocs } from '../../../services/live'

export default defineContextHandler(
  { module: 'canvas', access: 'canvas.comment.resolve' },
  async ({ event, ctx }) => {
    const commentId = uuidParam(event, 'id')
    const { resolved } = await parseBody(event, commentUpdateSchema)
    const comment = await withTenant(ctx.scope, (db) =>
      setCommentResolved(db, ctx, commentId, resolved),
    )
    liveDocs.notify(comment.boardId, { type: 'comments' })
    return comment
  },
)
