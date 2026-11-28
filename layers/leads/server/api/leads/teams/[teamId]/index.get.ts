import { getTeamOverview } from '../../../../services/pipeline'

/** Stages, counts and upcoming next steps of a team (pipeline page, team tab). */
export default defineApiHandler(
  { module: 'leads', access: 'leads.contact.read' },
  ({ event, ctx, db }) => getTeamOverview(db, ctx, uuidParam(event, 'teamId')),
)
