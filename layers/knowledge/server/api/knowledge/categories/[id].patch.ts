import { categoryUpdateSchema } from '../../../../shared/schemas'
import { updateCategory } from '../../../services/categories'

/** Renames a category and/or moves it one place up or down. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.category.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, categoryUpdateSchema)
    await updateCategory(db, ctx, uuidParam(event, 'id'), input)
    return { ok: true }
  },
)
