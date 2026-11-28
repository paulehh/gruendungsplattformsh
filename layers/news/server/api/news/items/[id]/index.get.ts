import { getItem } from '../../../../services/items'

export default defineApiHandler(
  { module: 'news', access: 'news.item.read' },
  ({ event, ctx, db }) => getItem(db, ctx, uuidParam(event, 'id')),
)
