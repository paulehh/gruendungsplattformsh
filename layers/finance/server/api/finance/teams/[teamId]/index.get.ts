import { getTeamFinance } from '../../../../services/plan'

export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.read' },
  async ({ event, ctx, db }) => getTeamFinance(db, ctx, uuidParam(event, 'teamId')),
)
