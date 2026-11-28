import { deleteItem } from '../../../../services/items'

export default defineApiHandler(
  { module: 'news', access: 'news.item.manage' },
  async ({ event, ctx, db }) => {
    await deleteItem(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
