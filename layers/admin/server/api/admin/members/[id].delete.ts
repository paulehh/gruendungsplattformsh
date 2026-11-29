import { removeMember } from '../../../services/members'

/** Removes a person from the organization and anonymizes their history (I9). */
export default defineApiHandler(
  { module: 'admin', access: 'admin.member.manage' },
  ({ event, ctx, db }) => removeMember(db, ctx, uuidParam(event, 'id')),
)
