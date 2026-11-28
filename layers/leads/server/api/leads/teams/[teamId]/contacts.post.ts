import { contactCreateSchema } from '../../../../../shared/schemas'
import { createContact } from '../../../../services/contacts'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) => {
    const contact = await createContact(
      db,
      ctx,
      uuidParam(event, 'teamId'),
      await parseBody(event, contactCreateSchema),
    )
    setResponseStatus(event, 201)
    return contact
  },
)
