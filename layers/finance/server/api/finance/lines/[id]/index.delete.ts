import { deleteLine } from '../../../../services/plan'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) => {
    await deleteLine(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
