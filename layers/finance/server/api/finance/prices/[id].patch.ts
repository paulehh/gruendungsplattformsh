import { priceModelUpdateSchema } from '../../../../shared/schemas'
import { updatePriceModel } from '../../../services/prices'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) =>
    updatePriceModel(
      db,
      ctx,
      uuidParam(event, 'id'),
      await parseBody(event, priceModelUpdateSchema),
    ),
)
