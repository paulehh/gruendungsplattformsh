import { requireActiveModel } from '../../../services/model'

/** Dimension keys and names – used by other modules (e.g. knowledge base links). */
export default defineApiHandler(
  { module: 'readiness', access: 'readiness.model.read' },
  async ({ ctx, db }) => {
    const model = await requireActiveModel(db, ctx.organization.id)
    return model.dimensions.map((dimension) => ({ key: dimension.key, name: dimension.name }))
  },
)
