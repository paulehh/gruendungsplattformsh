import { deleteCategory } from '../../../services/categories'

/** Deletes an empty category (409 `category_not_empty` otherwise). */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.category.manage' },
  async ({ event, ctx, db }) => {
    await deleteCategory(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
