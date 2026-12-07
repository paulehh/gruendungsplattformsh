import { teamMemberAddSchema } from '../../../../../../shared/schemas'
import { addTeamMember } from '../../../../../services/team-members'

export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, teamMemberAddSchema)
    setResponseStatus(event, 201)
    return addTeamMember(db, ctx, uuidParam(event, 'id'), input)
  },
)
