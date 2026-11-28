import { notFound } from '#layers/core/shared/errors'
import { getArticle } from '../../../services/articles'

const REF = /^[a-z0-9-]{1,100}$/i

/** One article by slug (or id). Hidden articles answer 404. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.read' },
  ({ event, ctx, db }) => {
    const ref = getRouterParam(event, 'ref') ?? ''
    if (!REF.test(ref)) throw notFound('article_not_found')
    return getArticle(db, ctx, ref)
  },
)
