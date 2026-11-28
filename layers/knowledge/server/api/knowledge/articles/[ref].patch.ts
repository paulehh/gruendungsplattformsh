import { articleUpdateSchema } from '../../../../shared/schemas'
import { updateArticle } from '../../../services/articles'
import { requestKnowledgeIndexing } from '../../../services/embedder'

/** Updates an article; `ref` must be the article id. Vectors follow after the commit. */
export default defineContextHandler(
  { module: 'knowledge', access: 'knowledge.article.manage' },
  async ({ event, ctx }) => {
    const input = await parseBody(event, articleUpdateSchema)
    const article = await withTenant(ctx.scope, (db) =>
      updateArticle(db, ctx, uuidParam(event, 'ref'), input),
    )
    await requestKnowledgeIndexing(ctx)
    return article
  },
)
