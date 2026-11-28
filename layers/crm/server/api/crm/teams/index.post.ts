import { teamCreateSchema } from '../../../../shared/schemas'
import { createTeam } from '../../../services/teams'

export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, teamCreateSchema)
    setResponseStatus(event, 201)
    return createTeam(db, ctx, input)
  },
)
