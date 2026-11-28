import { auditQuerySchema } from '../../../shared/schemas'
import { listAudit } from '../../services/audit'

export default defineApiHandler(
  { module: 'admin', access: 'admin.audit.read' },
  ({ event, ctx, db }) => {
    const { page } = parseQuery(event, auditQuerySchema)
    return listAudit(db, ctx, page)
  },
)
