import { deleteContact } from '../../../../services/contacts'

/** Deletes the contact together with its activities. */
export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.manage' },
  async ({ event, ctx, db }) => {
    await deleteContact(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
