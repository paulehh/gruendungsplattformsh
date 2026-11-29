import { desc } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { BackupOverviewDto } from '../../shared/backups'
import { backupOverview } from '../../shared/backups'
import { backupRun } from '../db/schema'

/** Most recent runs shown to admins. */
export const BACKUP_RUN_LIMIT = 30

/** The platform backup as admins see it: state and the latest runs (K3). */
export async function getBackupOverview(
  db: Tx,
  ctx: RequestContext,
  now = new Date(),
): Promise<BackupOverviewDto> {
  ctx.authorize('backup.run.read')
  const rows = await db
    .select()
    .from(backupRun)
    .orderBy(desc(backupRun.startedAt), desc(backupRun.id))
    .limit(BACKUP_RUN_LIMIT)
  return backupOverview(
    rows.map((row) => ({
      ...row,
      startedAt: row.startedAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString() ?? null,
    })),
    now,
  )
}
