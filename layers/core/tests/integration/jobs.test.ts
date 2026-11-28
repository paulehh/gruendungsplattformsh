import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { connectAsOwner, testAppUrl } from '../../../../tests/helpers/db'
import {
  enqueueJob,
  JOB_SCHEMA,
  registerJob,
  startJobs,
  stopJobs,
} from '../../server/services/jobs'

/**
 * The job queue with the unprivileged runtime role: the schema was installed
 * by the migration (owner), at runtime pg-boss only needs DML rights.
 */
const owner = connectAsOwner()
const silent = { info: () => {}, error: () => {} }

afterAll(async () => {
  await stopJobs()
  await owner.close()
})

async function waitFor(check: () => boolean, timeoutMs = 20_000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out')
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

describe('background jobs', () => {
  it('runs queued jobs and stores schedules with the runtime role', async () => {
    const received: Array<{ organizationId: string }> = []
    registerJob<{ organizationId: string }>({
      name: 'test.echo',
      async handler(data) {
        received.push(data)
      },
    })
    registerJob({ name: 'test.nightly', cron: '0 3 * * *', async handler() {} })

    await startJobs(testAppUrl(), silent)
    await enqueueJob('test.echo', { organizationId: 'org-1' })
    await waitFor(() => received.length > 0)
    expect(received).toEqual([{ organizationId: 'org-1' }])

    const schedules = await owner.db.execute<{ name: string; tz: string }>(
      sql`select name, timezone as tz from ${sql.identifier(JOB_SCHEMA)}.schedule order by name`,
    )
    expect(schedules.rows).toContainEqual({ name: 'test.nightly', tz: 'Europe/Berlin' })
  })

  it('refuses unknown jobs', async () => {
    await expect(enqueueJob('test.unknown', {})).rejects.toThrow('Unknown job')
  })
})
