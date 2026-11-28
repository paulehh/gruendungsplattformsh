import { DomainError } from '#layers/core/shared/errors'
import type { NewsFetchRequestDto } from '../../../shared/schemas'
import { requestNewsFetch } from '../../utils/news-jobs'

/** „Jetzt abrufen“: queues a fetch of all active sources of the organization. */
export default defineContextHandler(
  { module: 'news', access: 'news.source.manage' },
  async ({ event, ctx }): Promise<NewsFetchRequestDto> => {
    const queued = await requestNewsFetch(ctx.organization.id)
    if (queued === 'unavailable') throw new DomainError('jobs_unavailable', 503)
    if (queued === 'disabled') throw new DomainError('news_fetch_disabled', 503)
    setResponseStatus(event, 202)
    return { queued }
  },
)
