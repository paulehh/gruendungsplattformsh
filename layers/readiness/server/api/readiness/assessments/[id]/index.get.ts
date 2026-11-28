import { getAssessmentForm } from '../../../../services/rounds'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  ({ event, ctx, db }) => getAssessmentForm(db, ctx, uuidParam(event, 'id')),
)
