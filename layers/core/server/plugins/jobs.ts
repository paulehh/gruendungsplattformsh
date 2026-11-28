import { startJobs, stopJobs } from '../services/jobs'
import { useEnv } from '../env'

/**
 * Starts the background job queue (pg-boss) once per app instance. Modules
 * register their jobs in their own Nitro plugins; registration order does
 * not matter. JOBS_ENABLED=false turns workers and schedules off, e.g. for
 * extra web-only instances.
 */
export default defineNitroPlugin((nitroApp) => {
  const env = useEnv()
  if (!env.JOBS_ENABLED) {
    logger.info('jobs.disabled')
    return
  }
  // Defer until every plugin has run, so the first schedules are complete.
  setTimeout(() => {
    startJobs(env.DATABASE_URL, logger).catch((error: unknown) =>
      logger.error('jobs.start_failed', {
        error: error instanceof Error ? error.message : 'unknown',
      }),
    )
  }, 0)
  nitroApp.hooks.hook('close', () => stopJobs())
})
