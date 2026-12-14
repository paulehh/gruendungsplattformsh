import { todayKey } from '../../../../../../core/shared/time'
import { exportQuerySchema } from '../../../../../shared/schemas'
import { exportFile } from '../../../../services/export'
import { getTeamFinance } from '../../../../services/plan'

/**
 * Export of the plan as XLSX (all scenarios) or CSV (one scenario). The data
 * is read under RLS in a short transaction; the file is built afterwards and
 * always sent as attachment.
 */
export default defineContextHandler(
  { module: 'finance', access: 'finance.plan.read' },
  async ({ event, ctx }) => {
    const teamId = uuidParam(event, 'teamId')
    const query = parseQuery(event, exportQuerySchema)
    const data = await withTenant(ctx.scope, (db) => getTeamFinance(db, ctx, teamId))
    return sendDownload(event, exportFile(data, query, todayKey(), ctx.locale))
  },
)
