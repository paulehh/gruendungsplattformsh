import { noteCreateSchema } from '../../../../../shared/schemas'
import { createNote } from '../../../../services/notes'

export default defineApiHandler(
  { module: 'crm', access: 'crm.note.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, noteCreateSchema)
    setResponseStatus(event, 201)
    return createNote(db, ctx, uuidParam(event, 'id'), input)
  },
)
