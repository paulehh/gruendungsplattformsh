import { jobsRunning } from '../../../core/server/services/jobs'
import { isMaintenance } from '../services/migration'

/**
 * After a restart in maintenance mode (M14) the background jobs stay paused:
 * wait until the core plugin started them, then stop them again.
 */
export default defineNitroPlugin(() => {
  let attempts = 0
  const timer = setInterval(async () => {
    attempts += 1
    if (!jobsRunning() && attempts < 30) return
    clearInterval(timer)
    try {
      if (jobsRunning() && (await isMaintenance(useDb()))) await pauseJobs()
    } catch (error) {
      logger.warn('platform.maintenance_check_failed', {
        error: error instanceof Error ? error.name : 'unknown',
      })
    }
  }, 1000)
  timer.unref?.()
})
