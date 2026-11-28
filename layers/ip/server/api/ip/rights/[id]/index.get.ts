import { getRight } from '../../../../services/rights'

export default defineApiHandler({ module: 'ip', access: 'ip.right.read' }, ({ event, ctx, db }) =>
  getRight(db, ctx, uuidParam(event, 'id')),
)
