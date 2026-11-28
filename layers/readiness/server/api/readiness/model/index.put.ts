import { modelUpdateSchema } from '../../../../shared/types'
import { updateModel } from '../../../services/model'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.model.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, modelUpdateSchema)
    const model = await updateModel(db, ctx, input)
    await writeAudit(db, ctx, {
      action: 'readiness.model.updated',
      entityType: 'readiness_model',
      entityId: model.id,
    })
    return model
  },
)
