// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import { backupRun } from './schema'

const HOUR_MS = 3_600_000

/** Two demo runs of the nightly backup, so the overview is not empty in the demo. */
export async function seed(db: Database): Promise<void> {
  const now = Date.now()
  const runs = [30, 6].map((hoursAgo) => {
    const startedAt = new Date(now - hoursAgo * HOUR_MS)
    const stamp = startedAt.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
    return {
      name: stamp,
      status: 'ok' as const,
      databaseBytes: 2_400_000 + hoursAgo * 1000,
      filesBytes: 380_000,
      encrypted: true,
      keepDays: 30,
      startedAt,
      finishedAt: new Date(startedAt.getTime() + 42_000),
    }
  })
  await db.insert(backupRun).values(runs)
}
