import { useEnv } from '#layers/core/server/env'
import { enqueueJob, jobsRunning } from '#layers/core/server/services/jobs'
import type { NewsFetchJob } from '../services/fetch-run'
import { NEWS_FETCH_JOB } from '../services/fetch-run'

/**
 * Queues one fetch run of the organization (policy `stately`). `false`: a run
 * is already waiting and will pick up every source.
 */
export async function requestNewsFetch(
  organizationId: string,
): Promise<boolean | 'unavailable' | 'disabled'> {
  if (!useEnv().NEWS_FETCH_ENABLED) return 'disabled'
  if (!jobsRunning()) {
    logger.warn('news.fetch.jobs_disabled', { organizationId })
    return 'unavailable'
  }
  const id = await enqueueJob<NewsFetchJob>(
    NEWS_FETCH_JOB,
    { organizationId },
    { singletonKey: organizationId },
  )
  return id !== null
}
