import { PgBoss } from 'pg-boss'
import { CALENDAR_TIME_ZONE } from '../../shared/time'

/**
 * Background jobs on pg-boss (ADR 0012). Modules register their jobs from a
 * Nitro plugin with `registerJob()`; the core plugin (server/plugins/jobs.ts)
 * starts the queue once and attaches every registered job, no matter in which
 * order the plugins ran. Explicit imports only – usable outside Nitro.
 *
 * The job tables live in their own schema, created by `pnpm db:migrate` with
 * the owner role. At runtime pg-boss only reads and writes them.
 */
export const JOB_SCHEMA = 'pgboss'

export interface JobDefinition<T extends object = Record<string, never>> {
  /** Queue name: `<module>.<job>` with dots replaced by dashes is not needed – pg-boss accepts dots. */
  name: string
  /** Recurring run: cron expression in the platform time zone (Europe/Berlin). */
  cron?: string
  /** Attempts after the first failure (default 2). */
  retryLimit?: number
  /**
   * Does the work. Jobs carry ids only (organization, record, triggering
   * person) and open their own tenant transaction. Throw to retry.
   */
  handler(data: T): Promise<void>
}

export interface JobLogger {
  info(event: string, data?: Record<string, unknown>): void
  error(event: string, data?: Record<string, unknown>): void
}

const definitions = new Map<string, JobDefinition<object>>()
let boss: PgBoss | undefined
let log: JobLogger | undefined

async function attach(instance: PgBoss, job: JobDefinition<object>): Promise<void> {
  await instance.createQueue(job.name, {
    retryLimit: job.retryLimit ?? 2,
    retryDelay: 60,
    retryBackoff: true,
  })
  await instance.work<object>(job.name, async (jobs) => {
    for (const entry of jobs) {
      try {
        await job.handler(entry.data)
        log?.info('jobs.completed', { job: job.name, jobId: entry.id })
      } catch (error) {
        log?.error('jobs.failed', {
          job: job.name,
          jobId: entry.id,
          attempt: entry.retryCount,
          error: error instanceof Error ? error.name : 'unknown',
        })
        throw error
      }
    }
  })
  if (job.cron) {
    await instance.schedule(job.name, job.cron, null, { tz: CALENDAR_TIME_ZONE, missed: 'once' })
  } else {
    await instance.unschedule(job.name).catch(() => {})
  }
}

/** Registers a job. Safe to call before or after `startJobs()`. */
export function registerJob<T extends object>(job: JobDefinition<T>): void {
  definitions.set(job.name, job as JobDefinition<object>)
  if (boss) {
    attach(boss, job as JobDefinition<object>).catch((error: unknown) =>
      log?.error('jobs.attach_failed', {
        job: job.name,
        error: error instanceof Error ? error.message : 'unknown',
      }),
    )
  }
}

export function listJobs(): JobDefinition<object>[] {
  return [...definitions.values()]
}

/** Starts the queue with the runtime role. The schema must already exist (db:migrate). */
export async function startJobs(connectionString: string, logger: JobLogger): Promise<void> {
  if (boss) return
  log = logger
  const instance = new PgBoss({
    connectionString,
    schema: JOB_SCHEMA,
    max: 4,
    // Schema changes belong to `pnpm db:migrate` (owner role).
    migrate: false,
    createSchema: false,
  })
  instance.on('error', (error: Error) => logger.error('jobs.error', { error: error.message }))
  await instance.start()
  boss = instance
  for (const job of definitions.values()) await attach(instance, job)
  logger.info('jobs.started', { jobs: definitions.size })
}

export async function stopJobs(): Promise<void> {
  const instance = boss
  boss = undefined
  await instance?.stop({ graceful: true, timeout: 10_000 })
}

/** Queues a one-off run of a registered job. */
export async function enqueueJob<T extends object>(name: string, data: T): Promise<string | null> {
  if (!boss) throw new Error('Background jobs are not running')
  if (!definitions.has(name)) throw new Error(`Unknown job "${name}"`)
  return boss.send(name, data)
}

/**
 * Installs or upgrades the pg-boss schema. Runs as owner from the migration
 * script; afterwards the runtime role gets plain read/write rights on it.
 */
export async function installJobSchema(adminConnectionString: string): Promise<void> {
  const installer = new PgBoss({
    connectionString: adminConnectionString,
    schema: JOB_SCHEMA,
    max: 1,
    supervise: false,
    schedule: false,
  })
  await installer.start()
  await installer.stop({ graceful: false })
}
