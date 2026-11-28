import { deleteSource } from '../../../services/sources'

export default defineApiHandler(
  { module: 'news', access: 'news.source.manage' },
  async ({ event, ctx, db }) => {
    await deleteSource(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
