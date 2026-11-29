/**
 * State of the platform backup as admins see it (K3). Pure, so the page and
 * the tests share it. Backups run daily outside the app (scripts/backup.sh).
 */
export type BackupRunStatus = 'running' | 'ok' | 'failed'

export interface BackupRunDto {
  id: string
  name: string
  status: BackupRunStatus
  databaseBytes: number | null
  filesBytes: number | null
  encrypted: boolean
  keepDays: number | null
  errorCode: string | null
  startedAt: string
  finishedAt: string | null
}

export type BackupState = 'ok' | 'stale' | 'failed' | 'none'

export interface BackupOverviewDto {
  state: BackupState
  /** Last successful backup. */
  lastOk: BackupRunDto | null
  runs: BackupRunDto[]
}

/** A daily schedule plus margin: older than this, the last backup is overdue. */
export const BACKUP_STALE_HOURS = 26
/** A run that is still "running" after this long was interrupted. */
export const BACKUP_INTERRUPTED_HOURS = 6

const HOUR_MS = 3_600_000

/** A run that never finished counts as failed once it is old enough. */
export function effectiveStatus(run: BackupRunDto, now: Date): BackupRunStatus {
  if (run.status !== 'running') return run.status
  const age = now.getTime() - new Date(run.startedAt).getTime()
  return age > BACKUP_INTERRUPTED_HOURS * HOUR_MS ? 'failed' : 'running'
}

/** `stored` newest first; interrupted runs are reported as failed. */
export function backupOverview(stored: BackupRunDto[], now: Date): BackupOverviewDto {
  const runs = stored.map((run) => ({ ...run, status: effectiveStatus(run, now) }))
  const lastOk = runs.find((run) => run.status === 'ok') ?? null
  const latest = runs.find((run) => run.status !== 'running')
  let state: BackupState
  if (!runs.length) state = 'none'
  else if (latest?.status === 'failed') state = 'failed'
  else if (
    !lastOk ||
    now.getTime() - new Date(lastOk.startedAt).getTime() > BACKUP_STALE_HOURS * HOUR_MS
  )
    state = 'stale'
  else state = 'ok'
  return { state, lastOk, runs }
}
