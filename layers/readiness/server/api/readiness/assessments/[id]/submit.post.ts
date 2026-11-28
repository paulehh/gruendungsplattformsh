import { submitAssessment } from '../../../../services/rounds'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  ({ event, ctx, db }) => submitAssessment(db, ctx, uuidParam(event, 'id')),
)
