import { commentCreateSchema } from '../../../../../shared/schemas'
import { createComment } from '../../../../services/comments'
import { liveDocs } from '../../../../services/live'

/** Adds a comment; open realtime sessions reload their comments after the commit. */
export default defineContextHandler(
  { module: 'canvas', access: 'canvas.comment.manage' },
  async ({ event, ctx }) => {
    const boardId = uuidParam(event, 'id')
    const input = await parseBody(event, commentCreateSchema)
    const comment = await withTenant(ctx.scope, (db) => createComment(db, ctx, boardId, input))
    liveDocs.notify(boardId, { type: 'comments' })
    setResponseStatus(event, 201)
    return comment
  },
)
