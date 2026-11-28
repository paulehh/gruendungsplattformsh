import { listPhases } from '../../../services/phases'

export default defineApiHandler({ module: 'admin', access: 'admin.phase.manage' }, ({ ctx, db }) =>
  listPhases(db, ctx),
)
