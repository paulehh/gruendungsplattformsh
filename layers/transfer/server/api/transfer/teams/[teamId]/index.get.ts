import { previewTeamPackage } from '../../../../services/team-export'

/** Areas and number of entries of a team package, before downloading. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.team_export.run' },
  ({ event, db, ctx }) => previewTeamPackage(db, ctx, uuidParam(event, 'teamId')),
)
