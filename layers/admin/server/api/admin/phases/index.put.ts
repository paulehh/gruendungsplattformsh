import { phasesUpdateSchema } from '../../../../shared/schemas'
import { replacePhases } from '../../../services/phases'

/** Saves all support phases at once (create, rename, reorder, remove). */
export default defineApiHandler(
  { module: 'admin', access: 'admin.phase.manage' },
  async ({ event, ctx, db }) => replacePhases(db, ctx, await parseBody(event, phasesUpdateSchema)),
)
