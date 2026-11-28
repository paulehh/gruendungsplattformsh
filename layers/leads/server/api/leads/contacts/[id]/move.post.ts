import { contactMoveSchema } from '../../../../../shared/schemas'
import { moveContact } from '../../../../services/pipeline'

/** Kanban: moves the contact into a stage of its team, at a position. */
export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) =>
    moveContact(db, ctx, uuidParam(event, 'id'), await parseBody(event, contactMoveSchema)),
)
