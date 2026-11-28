import { getBoard } from '../../../../services/pipeline'

export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.read' },
  ({ event, ctx, db }) => getBoard(db, ctx, uuidParam(event, 'teamId')),
)
