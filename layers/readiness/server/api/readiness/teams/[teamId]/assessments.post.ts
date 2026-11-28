import { startAssessmentSchema } from '../../../../../shared/types'
import { startAssessment } from '../../../../services/rounds'

/** Starts or continues the self/external assessment in the team's open round. */
export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  async ({ event, ctx, db }) => {
    const { kind } = await parseBody(event, startAssessmentSchema)
    return startAssessment(db, ctx, uuidParam(event, 'teamId'), kind)
  },
)
