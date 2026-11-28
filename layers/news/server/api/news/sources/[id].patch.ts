import { sourceUpdateSchema } from '../../../../shared/schemas'
import { updateSource } from '../../../services/sources'

export default defineApiHandler(
  { module: 'news', access: 'news.source.manage' },
  async ({ event, ctx, db }) =>
    updateSource(db, ctx, uuidParam(event, 'id'), await parseBody(event, sourceUpdateSchema)),
)
