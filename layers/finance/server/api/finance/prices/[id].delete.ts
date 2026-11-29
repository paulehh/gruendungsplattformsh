import { deletePriceModel } from '../../../services/prices'

/** Deletes a price model that no line of the plan uses (409 otherwise). */
export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) => {
    await deletePriceModel(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
