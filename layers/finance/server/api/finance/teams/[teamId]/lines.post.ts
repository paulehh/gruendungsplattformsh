import { lineCreateSchema } from '../../../../../shared/schemas'
import { createLine } from '../../../../services/plan'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) => {
    const line = await createLine(
      db,
      ctx,
      uuidParam(event, 'teamId'),
      await parseBody(event, lineCreateSchema),
    )
    setResponseStatus(event, 201)
    return line
  },
)
