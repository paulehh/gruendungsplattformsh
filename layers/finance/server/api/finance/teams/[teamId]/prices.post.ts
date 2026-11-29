import { priceModelCreateSchema } from '../../../../../shared/schemas'
import { createPriceModel } from '../../../../services/prices'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) => {
    const model = await createPriceModel(
      db,
      ctx,
      uuidParam(event, 'teamId'),
      await parseBody(event, priceModelCreateSchema),
    )
    setResponseStatus(event, 201)
    return model
  },
)
