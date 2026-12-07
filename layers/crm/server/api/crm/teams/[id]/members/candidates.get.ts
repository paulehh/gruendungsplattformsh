import { listMemberCandidates } from '../../../../../services/team-members'

/** Founders of the organization who can be added to the team. */
export default defineApiHandler(
  { module: 'crm', access: 'core.team.manage' },
  async ({ event, ctx, db }) => listMemberCandidates(db, ctx, uuidParam(event, 'id')),
)
