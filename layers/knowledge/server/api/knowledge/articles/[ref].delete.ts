import { deleteArticle } from '../../../services/articles'

/** Deletes an article; `ref` must be the article id. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.article.manage' },
  async ({ event, ctx, db }) => {
    await deleteArticle(db, ctx, uuidParam(event, 'ref'))
    return { ok: true }
  },
)
