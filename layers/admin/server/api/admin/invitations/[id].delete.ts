import { revokeInvitation } from '../../../services/invitations'

export default defineApiHandler(
  { module: 'admin', access: 'admin.invitation.manage' },
  async ({ event, ctx, db }) => {
    await revokeInvitation(db, ctx, uuidParam(event, 'id'))
    return { ok: true }
  },
)
