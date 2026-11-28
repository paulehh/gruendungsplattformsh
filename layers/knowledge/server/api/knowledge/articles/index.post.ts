import { articleCreateSchema } from '../../../../shared/schemas'
import { createArticle } from '../../../services/articles'

export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, articleCreateSchema)
    setResponseStatus(event, 201)
    return createArticle(db, ctx, input)
  },
)
