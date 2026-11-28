import { sourceCreateSchema } from '../../../../shared/schemas'
import { createSource } from '../../../services/sources'
import { requestNewsFetch } from '../../../utils/news-jobs'

/** Creates a source and – once it is committed – queues a fetch of the organization. */
export default defineContextHandler(
  { module: 'news', access: 'news.source.manage' },
  async ({ event, ctx }) => {
    const input = await parseBody(event, sourceCreateSchema)
    const source = await withTenant(ctx.scope, (db) => createSource(db, ctx, input))
    if (source.active) await requestNewsFetch(ctx.organization.id)
    setResponseStatus(event, 201)
    return source
  },
)
