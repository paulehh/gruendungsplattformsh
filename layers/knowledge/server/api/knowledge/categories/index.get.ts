import { listCategories } from '../../../services/categories'

/** Categories with the number of articles the caller may see. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.read' },
  ({ ctx, db }) => listCategories(db, ctx),
)
