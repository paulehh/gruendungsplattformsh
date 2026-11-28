import { rightUpdateSchema } from '../../../../../shared/schemas'
import { updateRight } from '../../../../services/rights'

export default defineApiHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx, db }) =>
    updateRight(db, ctx, uuidParam(event, 'id'), await parseBody(event, rightUpdateSchema)),
)
