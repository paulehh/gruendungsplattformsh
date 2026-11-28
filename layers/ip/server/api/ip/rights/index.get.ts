import { rightListQuerySchema } from '../../../../shared/schemas'
import { listRights } from '../../../services/rights'

export default defineApiHandler({ module: 'ip', access: 'ip.right.read' }, ({ event, ctx, db }) =>
  listRights(db, ctx, parseQuery(event, rightListQuerySchema)),
)
