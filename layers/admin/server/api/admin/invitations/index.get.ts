import { listInvitations } from '../../../services/invitations'

export default defineApiHandler(
  { module: 'admin', access: 'admin.invitation.manage' },
  ({ ctx, db }) => listInvitations(db, ctx),
)
