import { commentCreateSchema } from '../../../../../shared/schemas'
import { createComment } from '../../../../services/comments'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.comment.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, commentCreateSchema)
    const comment = await createComment(db, ctx, uuidParam(event, 'id'), input)
    setResponseStatus(event, 201)
    return comment
  },
)
