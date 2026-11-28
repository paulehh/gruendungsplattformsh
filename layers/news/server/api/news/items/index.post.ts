import { itemCreateSchema } from '../../../../shared/schemas'
import { createItem } from '../../../services/items'

/** An item entered by hand – curated right away. */
export default defineApiHandler(
  { module: 'news', access: 'news.item.manage' },
  async ({ event, ctx, db }) => {
    const item = await createItem(db, ctx, await parseBody(event, itemCreateSchema))
    setResponseStatus(event, 201)
    return item
  },
)
