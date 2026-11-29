import { modules } from '#gp/modules'
import { registerJob } from '../services/jobs'
import { RETENTION_JOB, runRetentionPurge } from '../services/retention'

/**
 * Deletes data past its retention period daily at 3:30 (platform time zone),
 * see `docs/retention.md`. Logs only table names and counts.
 */
export default defineNitroPlugin(() => {
  registerJob({
    name: RETENTION_JOB,
    cron: '30 3 * * *',
    policy: 'stately',
    async handler() {
      const result = await runRetentionPurge({ db: useDb(), modules })
      logger.info('core.retention.purged', { ...result })
    },
  })
})
