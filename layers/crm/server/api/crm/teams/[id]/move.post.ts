import { teamMoveSchema } from '../../../../../shared/schemas'
import { moveTeam } from '../../../../services/teams'

/** Kanban: move a team to a position inside a phase. */
export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, teamMoveSchema)
    return moveTeam(db, ctx, uuidParam(event, 'id'), input)
  },
)
