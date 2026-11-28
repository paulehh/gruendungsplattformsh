import { articleListQuerySchema } from '../../../../shared/schemas'
import { listArticles } from '../../../services/articles'
import { embedSearchQuery } from '../../../services/embedder'

/**
 * Paginated article list with optional search and filters. Runs without an
 * open transaction: with semantic search the query is embedded first.
 */
export default defineContextHandler(
  { module: 'knowledge', access: 'knowledge.article.read' },
  async ({ event, ctx }) => {
    const query = parseQuery(event, articleListQuerySchema)
    const queryVector = query.q ? await embedSearchQuery(ctx, query.q) : null
    return withTenant(ctx.scope, (db) => listArticles(db, ctx, query, { queryVector }))
  },
)
