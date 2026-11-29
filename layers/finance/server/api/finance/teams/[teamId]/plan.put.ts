import { planUpdateSchema } from '../../../../../shared/schemas'
import { savePlan } from '../../../../services/plan'

/** Creates the team's plan or changes its settings and scenarios. */
export default defineApiHandler(
  { module: 'finance', access: 'finance.plan.manage' },
  async ({ event, ctx, db }) =>
    savePlan(db, ctx, uuidParam(event, 'teamId'), await parseBody(event, planUpdateSchema)),
)
