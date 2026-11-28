import { requireActiveModel } from '../../../services/model'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.model.read' },
  ({ ctx, db }) => requireActiveModel(db, ctx.organization.id),
)
