import { articleListQuerySchema } from '../../../../shared/schemas'
import { listArticles } from '../../../services/articles'

/** Paginated article list with optional full-text search and filters. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.read' },
  ({ event, ctx, db }) => listArticles(db, ctx, parseQuery(event, articleListQuerySchema)),
)
