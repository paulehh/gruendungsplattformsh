import { listNotes } from '../../../../services/notes'

export default defineApiHandler({ module: 'crm', access: 'crm.note.read' }, ({ event, ctx, db }) =>
  listNotes(db, ctx, uuidParam(event, 'id')),
)
