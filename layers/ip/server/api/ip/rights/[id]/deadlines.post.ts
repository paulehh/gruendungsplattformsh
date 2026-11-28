import { deadlineCreateSchema } from '../../../../../shared/schemas'
import { createDeadline } from '../../../../services/deadlines'

export default defineApiHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx, db }) => {
    const deadline = await createDeadline(
      db,
      ctx,
      uuidParam(event, 'id'),
      await parseBody(event, deadlineCreateSchema),
    )
    setResponseStatus(event, 201)
    return deadline
  },
)
