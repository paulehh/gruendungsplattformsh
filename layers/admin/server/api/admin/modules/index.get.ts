import { listModuleStates } from '../../../services/modules'

export default defineApiHandler({ module: 'admin', access: 'admin.module.manage' }, ({ ctx, db }) =>
  listModuleStates(db, ctx, useModuleDefinitions()),
)
