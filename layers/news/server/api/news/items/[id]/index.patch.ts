import { itemUpdateSchema } from '../../../../../shared/schemas'
import { updateItem } from '../../../../services/items'

export default defineApiHandler(
  { module: 'news', access: 'news.item.manage' },
  async ({ event, ctx, db }) =>
    updateItem(db, ctx, uuidParam(event, 'id'), await parseBody(event, itemUpdateSchema)),
)
