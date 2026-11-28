import { deleteComment } from '../../../services/comments'
import { liveDocs } from '../../../services/live'

export default defineContextHandler(
  { module: 'canvas', access: 'canvas.comment.manage' },
  async ({ event, ctx }) => {
    const commentId = uuidParam(event, 'id')
    const { boardId } = await withTenant(ctx.scope, (db) => deleteComment(db, ctx, commentId))
    liveDocs.notify(boardId, { type: 'comments' })
    return { ok: true }
  },
)
