import { modules } from '#gp/modules'
import { useEnv } from '#layers/core/server/env'
import { registerJob } from '#layers/core/server/services/jobs'
import { todayKey } from '#layers/core/shared/time'
import { runWeeklyDigest, WEEKLY_DIGEST_JOB } from '../services/digest-job'

/**
 * Weekly digest for the advisory team, Mondays at 7:00 (platform time zone).
 * If mails fail, the job fails and pg-boss retries it; digests that went out
 * are not sent again.
 */
export default defineNitroPlugin(() => {
  registerJob({
    name: WEEKLY_DIGEST_JOB,
    cron: '0 7 * * 1',
    async handler() {
      const result = await runWeeklyDigest({
        db: useDb(),
        modules,
        today: todayKey(),
        appUrl: useEnv().APP_URL,
        send: sendMail,
        log: (event, data) => logger.warn(event, data),
      })
      logger.info('crm.digest.done', { ...result })
      if (result.failedMails > 0) throw new Error('digest_delivery_failed')
    },
  })
})
