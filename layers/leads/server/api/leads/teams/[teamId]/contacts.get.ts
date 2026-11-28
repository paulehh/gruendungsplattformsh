import { contactListQuerySchema } from '../../../../../shared/schemas'
import { listContacts } from '../../../../services/contacts'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.read' },
  ({ event, ctx, db }) =>
    listContacts(db, ctx, uuidParam(event, 'teamId'), parseQuery(event, contactListQuerySchema)),
)
