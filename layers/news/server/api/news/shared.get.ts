import { sharedListQuerySchema } from '../../../shared/schemas'
import { listSharedNews } from '../../services/shares'

/** Items the advisory team forwarded – to one team or to every team the person may see. */
export default defineApiHandler(
  { module: 'news', access: 'news.share.read' },
  ({ event, ctx, db }) => listSharedNews(db, ctx, parseQuery(event, sharedListQuerySchema)),
)
