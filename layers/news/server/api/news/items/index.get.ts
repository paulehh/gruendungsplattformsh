import { itemListQuerySchema } from '../../../../shared/schemas'
import { listItems } from '../../../services/items'

export default defineApiHandler(
  { module: 'news', access: 'news.item.read' },
  ({ event, ctx, db }) => listItems(db, ctx, parseQuery(event, itemListQuerySchema)),
)
