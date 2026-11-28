import { modules } from '#gp/modules'
import { useEnv } from '#layers/core/server/env'
import { registerJob } from '#layers/core/server/services/jobs'
import { todayKey } from '#layers/core/shared/time'
import { runDeadlineReminders } from '../services/reminders'

/**
 * Daily reminder e-mails for deadlines, every morning at 7:00 (platform time
 * zone). If mails fail, the job fails and pg-boss retries it; stages that went
 * out are not sent again.
 */
export default defineNitroPlugin(() => {
  registerJob({
    name: 'ip.deadline-reminders',
    cron: '0 7 * * *',
    async handler() {
      const result = await runDeadlineReminders({
        db: useDb(),
        modules,
        today: todayKey(),
        appUrl: useEnv().APP_URL,
        send: sendMail,
        log: (event, data) => logger.warn(event, data),
      })
      logger.info('ip.reminders.done', { ...result })
      if (result.failedMails > 0) throw new Error('reminder_delivery_failed')
    },
  })
})
