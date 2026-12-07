import { teamMemberUpdateSchema } from '../../../../../../shared/schemas'
import { updateTeamMember } from '../../../../../services/team-members'

export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, teamMemberUpdateSchema)
    return updateTeamMember(db, ctx, uuidParam(event, 'id'), uuidParam(event, 'userId'), input)
  },
)
