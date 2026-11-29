import { lineMoveSchema } from '../../../../../shared/schemas'
import { moveLine } from '../../../../services/plan'

/** Moves a line one place up or down among the lines of its kind. */
export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) => {
    const { direction } = await parseBody(event, lineMoveSchema)
    await moveLine(db, ctx, uuidParam(event, 'id'), direction)
    setResponseStatus(event, 204)
    return null
  },
)
