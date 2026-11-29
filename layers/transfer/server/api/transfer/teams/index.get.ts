import { listExportableTeams } from '../../../services/team-export'

/** Teams the caller may download the package of. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.team_export.run' },
  ({ db, ctx }) => listExportableTeams(db, ctx),
)
