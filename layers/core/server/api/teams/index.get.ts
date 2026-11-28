import { listTeams } from '../../services/teams'

/** Teams the caller may see (all for the advisory team, own teams for founders). */
export default defineApiHandler({ access: 'core.team.read' }, ({ ctx, db }) => listTeams(db, ctx))
