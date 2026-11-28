import { sql } from 'drizzle-orm'
import { modules } from '#gp/modules'
import { useEnv } from '#layers/core/server/env'
import { enqueueJob, registerJob } from '#layers/core/server/services/jobs'
import { todayKey } from '#layers/core/shared/time'
import type { NewsFetchJob } from '../services/fetch-run'
import { NEWS_FETCH_JOB, NEWS_SCHEDULE_JOB, runNewsFetch } from '../services/fetch-run'
import { createNewsFetcher } from '../utils/news-fetcher'

/**
 * News sources are fetched by the server only (ADR 0019): three times a day
 * one run per organization, and on request („Jetzt abrufen“, new source).
 */
export default defineNitroPlugin(() => {
  registerJob({
    name: NEWS_SCHEDULE_JOB,
    cron: '15 6,12,18 * * *',
    async handler() {
      if (!useEnv().NEWS_FETCH_ENABLED) return
      const organizations = await useDb().execute<{ id: string }>(
        sql`select id from app_organization_ids() as id`,
      )
      for (const { id } of organizations.rows) {
        await enqueueJob<NewsFetchJob>(NEWS_FETCH_JOB, { organizationId: id }, { singletonKey: id })
      }
    },
  })

  registerJob<NewsFetchJob>({
    name: NEWS_FETCH_JOB,
    policy: 'stately',
    retryLimit: 0,
    async handler({ organizationId }) {
      const env = useEnv()
      if (!env.NEWS_FETCH_ENABLED) return
      const result = await runNewsFetch({
        db: useDb(),
        modules,
        env,
        organizationId,
        fetcher: createNewsFetcher(),
        today: todayKey(),
        log: (event, data) => logger.warn(event, data),
      })
      logger.info('news.fetch.done', { organizationId, ...result })
    },
  })
})
