import { startJobs, stopJobs } from '../../../core/server/services/jobs'
import { useEnv } from '../../../core/server/env'
import type { FileStore } from '../services/migration'

/**
 * Runtime glue of the move (M14): file storage, owner connection and the
 * background jobs, which pause in maintenance mode and during an import.
 */
export function useMigrationFiles(): FileStore {
  const storage = useStorage('files')
  return {
    getKeys: (base) => storage.getKeys(base),
    getItemRaw: (key) => storage.getItemRaw(key),
    setItemRaw: (key, value) => storage.setItemRaw(key, value),
  }
}

/** Owner connection (no RLS); the move replaces the whole database. */
export function useOwnerUrl(): string {
  const url = useEnv().DATABASE_ADMIN_URL
  if (!url) throw createError({ statusCode: 500, data: { code: 'migration_admin_url_missing' } })
  return url
}

export async function pauseJobs(): Promise<void> {
  await stopJobs()
  logger.info('platform.jobs_paused')
}

export async function resumeJobs(): Promise<void> {
  const env = useEnv()
  if (!env.JOBS_ENABLED) return
  await startJobs(env.DATABASE_URL, logger)
}
