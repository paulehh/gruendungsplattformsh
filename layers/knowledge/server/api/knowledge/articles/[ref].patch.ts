import { articleUpdateSchema } from '../../../../shared/schemas'
import { updateArticle } from '../../../services/articles'

/** Updates an article; `ref` must be the article id. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, articleUpdateSchema)
    return updateArticle(db, ctx, uuidParam(event, 'ref'), input)
  },
)
