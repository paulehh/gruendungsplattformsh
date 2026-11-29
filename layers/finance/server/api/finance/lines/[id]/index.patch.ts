import { lineUpdateSchema } from '../../../../../shared/schemas'
import { updateLine } from '../../../../services/plan'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) =>
    updateLine(db, ctx, uuidParam(event, 'id'), await parseBody(event, lineUpdateSchema)),
)
