import { linkCreateSchema } from '../../../../../../../core/shared/links'
import { addNoteLink } from '../../../../../services/notes'

/** Adds a link to a file to an internal note (N1). */
export default defineApiHandler(
  { module: 'crm', access: 'crm.note.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, linkCreateSchema)
    return addNoteLink(db, ctx, uuidParam(event, 'id'), input)
  },
)
