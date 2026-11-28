import { removeShare } from '../../../services/shares'

/** Takes a forwarded item back from a team. */
export default defineApiHandler(
  { module: 'news', access: 'news.item.manage' },
  async ({ event, ctx, db }) => {
    await removeShare(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
