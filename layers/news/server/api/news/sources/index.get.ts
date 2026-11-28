import { listSources } from '../../../services/sources'

export default defineApiHandler({ module: 'news', access: 'news.item.read' }, ({ ctx, db }) =>
  listSources(db, ctx),
)
