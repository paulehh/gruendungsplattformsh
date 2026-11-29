import { createTeamPackage } from '../../../../services/team-export'

/** The team package as ZIP; contains only what the caller may read. */
export default defineApiHandler(
  { module: 'transfer', access: 'transfer.team_export.run' },
  async ({ event, db, ctx }) =>
    sendDownload(event, await createTeamPackage(db, ctx, uuidParam(event, 'teamId'))),
)
