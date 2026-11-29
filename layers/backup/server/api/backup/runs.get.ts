import { getBackupOverview } from '../../services/runs'

/** State of the platform backup and the latest runs (admins). */
export default defineApiHandler({ module: 'backup', access: 'backup.run.read' }, ({ ctx, db }) =>
  getBackupOverview(db, ctx),
)
