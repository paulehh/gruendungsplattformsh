import { articleCreateSchema } from '../../../../shared/schemas'
import { createArticle } from '../../../services/articles'
import { requestKnowledgeIndexing } from '../../../services/embedder'

/** Creates an article; its vectors are computed after the commit. */
export default defineContextHandler(
  { module: 'knowledge', access: 'knowledge.article.manage' },
  async ({ event, ctx }) => {
    const input = await parseBody(event, articleCreateSchema)
    const article = await withTenant(ctx.scope, (db) => createArticle(db, ctx, input))
    await requestKnowledgeIndexing(ctx)
    setResponseStatus(event, 201)
    return article
  },
)
