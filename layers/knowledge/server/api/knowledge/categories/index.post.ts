import { categoryCreateSchema } from '../../../../shared/schemas'
import { createCategory } from '../../../services/categories'

export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.category.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, categoryCreateSchema)
    setResponseStatus(event, 201)
    return createCategory(db, ctx, input)
  },
)
