import { stagesUpdateSchema } from '../../../../../shared/schemas'
import { replaceStages } from '../../../../services/pipeline'

/** Replaces the whole pipeline of the team (create, rename, reorder, remove). */
export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) =>
    replaceStages(db, ctx, uuidParam(event, 'teamId'), await parseBody(event, stagesUpdateSchema)),
)
