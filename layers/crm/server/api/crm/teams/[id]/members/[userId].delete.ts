import { removeTeamMember } from '../../../../../services/team-members'

export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => {
    await removeTeamMember(db, ctx, uuidParam(event, 'id'), uuidParam(event, 'userId'))
    return { ok: true }
  },
)
