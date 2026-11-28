import { getContact } from '../../../../services/contacts'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.read' },
  ({ event, ctx, db }) => getContact(db, ctx, uuidParam(event, 'id')),
)
