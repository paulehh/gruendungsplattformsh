import { teamExportQuerySchema } from '../../../../shared/schemas'
import { exportTeamList } from '../../../services/list-export'

/** All teams matching search and filters of the table as XLSX, CSV or JSON (J1). */
export default defineApiHandler(
  { module: 'crm', access: 'crm.board.read' },
  async ({ event, ctx, db }) =>
    sendDownload(event, await exportTeamList(db, ctx, parseQuery(event, teamExportQuerySchema))),
)
