import { describe, expect, it } from 'vitest'
import type { BackupRunDto } from '../../shared/backups'
import { backupOverview } from '../../shared/backups'

const NOW = new Date('2026-11-29T10:00:00.000Z')
const run = (startedAt: string, status: BackupRunDto['status']): BackupRunDto => ({
  id: startedAt,
  name: startedAt,
  status,
  databaseBytes: 1000,
  filesBytes: null,
  encrypted: true,
  keepDays: 30,
  errorCode: status === 'failed' ? 'pg_dump' : null,
  startedAt,
  finishedAt: status === 'running' ? null : startedAt,
})

describe('backup state', () => {
  it('is none without runs', () => {
    expect(backupOverview([], NOW)).toEqual({ state: 'none', lastOk: null, runs: [] })
  })

  it('is ok after a successful run within the last day', () => {
    const overview = backupOverview([run('2026-11-29T02:30:00.000Z', 'ok')], NOW)
    expect(overview.state).toBe('ok')
    expect(overview.lastOk?.name).toBe('2026-11-29T02:30:00.000Z')
  })

  it('is stale when the last success is older than 26 hours', () => {
    expect(backupOverview([run('2026-11-28T02:30:00.000Z', 'ok')], NOW).state).toBe('stale')
  })

  it('is failed when the latest finished run failed', () => {
    const runs = [run('2026-11-29T02:30:00.000Z', 'failed'), run('2026-11-28T09:00:00.000Z', 'ok')]
    const overview = backupOverview(runs, NOW)
    expect(overview.state).toBe('failed')
    expect(overview.lastOk?.status).toBe('ok')
  })

  it('ignores a run in progress, but treats a run hanging for hours as failed', () => {
    const fresh = [
      run('2026-11-29T09:55:00.000Z', 'running'),
      run('2026-11-29T02:30:00.000Z', 'ok'),
    ]
    expect(backupOverview(fresh, NOW).state).toBe('ok')
    const hanging = [
      run('2026-11-29T02:30:00.000Z', 'running'),
      run('2026-11-28T20:00:00.000Z', 'ok'),
    ]
    const overview = backupOverview(hanging, NOW)
    expect(overview.state).toBe('failed')
    expect(overview.runs[0]!.status).toBe('failed')
  })
})
