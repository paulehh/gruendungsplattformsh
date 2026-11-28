import { deleteNote } from '../../../services/notes'

export default defineApiHandler(
  { module: 'crm', access: 'crm.note.manage' },
  async ({ event, ctx, db }) => {
    await deleteNote(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
