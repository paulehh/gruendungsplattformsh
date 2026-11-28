import { deleteComment } from '../../../services/comments'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.comment.manage' },
  async ({ event, ctx, db }) => {
    await deleteComment(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
