import { todayKey } from '../../../../../core/shared/time'
import type { IpTeamDto } from '../../../../shared/schemas'
import { listUpcomingDeadlines } from '../../../services/deadlines'
import { listTeamRights } from '../../../services/rights'

/** Rights and upcoming deadlines of one team (team page and team tab). */
export default defineApiHandler(
  { module: 'ip', access: 'ip.right.read' },
  async ({ event, ctx, db }): Promise<IpTeamDto> => {
    const teamId = uuidParam(event, 'teamId')
    const { team, rights } = await listTeamRights(db, ctx, teamId)
    const deadlines = await listUpcomingDeadlines(
      db,
      ctx,
      { teamId, days: 90, limit: 20 },
      todayKey(),
    )
    return { team, rights, deadlines }
  },
)
