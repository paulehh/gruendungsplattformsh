import { listMembers } from '../../../services/members'

export default defineApiHandler({ module: 'admin', access: 'admin.member.read' }, ({ ctx, db }) =>
  listMembers(db, ctx),
)
