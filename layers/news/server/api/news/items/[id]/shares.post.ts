import { shareCreateSchema } from '../../../../../shared/schemas'
import { shareItem } from '../../../../services/shares'

/** Forwards an item to founding teams (takes it over if it was new). */
export default defineApiHandler(
  { module: 'news', access: 'news.item.manage' },
  async ({ event, ctx, db }) =>
    shareItem(db, ctx, uuidParam(event, 'id'), await parseBody(event, shareCreateSchema)),
)
