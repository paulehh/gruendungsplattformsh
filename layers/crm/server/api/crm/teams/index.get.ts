import { teamListQuerySchema } from '../../../../shared/schemas'
import { listTeamsForTable } from '../../../services/teams'

/** Team table: server-side pagination, sorting and filtering. */
export default defineApiHandler({ module: 'crm', access: 'crm.board.read' }, ({ event, ctx, db }) =>
  listTeamsForTable(db, ctx, parseQuery(event, teamListQuerySchema)),
)
