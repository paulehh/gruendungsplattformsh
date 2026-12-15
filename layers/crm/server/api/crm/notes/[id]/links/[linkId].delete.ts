import { removeNoteLink } from '../../../../../services/notes'

export default defineApiHandler(
  { module: 'crm', access: 'crm.note.manage' },
  async ({ event, ctx, db }) => {
    await removeNoteLink(db, ctx, uuidParam(event, 'id'), uuidParam(event, 'linkId'))
    return { ok: true }
  },
)
