import { todayKey } from '../../../../../core/shared/time'
import { upcomingQuerySchema } from '../../../../shared/schemas'
import { listUpcomingDeadlines } from '../../../services/deadlines'

export default defineApiHandler({ module: 'ip', access: 'ip.right.read' }, ({ event, ctx, db }) =>
  listUpcomingDeadlines(db, ctx, parseQuery(event, upcomingQuerySchema), todayKey()),
)
