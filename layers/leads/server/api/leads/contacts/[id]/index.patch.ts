import { contactUpdateSchema } from '../../../../../shared/schemas'
import { updateContact } from '../../../../services/contacts'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) =>
    updateContact(db, ctx, uuidParam(event, 'id'), await parseBody(event, contactUpdateSchema)),
)
