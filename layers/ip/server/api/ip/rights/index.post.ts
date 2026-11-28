import { rightCreateSchema } from '../../../../shared/schemas'
import { createRight } from '../../../services/rights'

export default defineApiHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx, db }) => {
    const right = await createRight(db, ctx, await parseBody(event, rightCreateSchema))
    setResponseStatus(event, 201)
    return right
  },
)
