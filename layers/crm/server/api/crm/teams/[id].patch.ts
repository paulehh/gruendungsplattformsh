import { teamUpdateSchema } from '../../../../shared/schemas'
import { updateTeam } from '../../../services/teams'

export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, teamUpdateSchema)
    return updateTeam(db, ctx, uuidParam(event, 'id'), input)
  },
)
