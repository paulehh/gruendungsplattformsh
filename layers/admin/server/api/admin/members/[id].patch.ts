import { memberUpdateSchema } from '../../../../shared/schemas'
import { updateMember } from '../../../services/members'

export default defineApiHandler(
  { module: 'admin', access: 'admin.member.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, memberUpdateSchema)
    return updateMember(db, ctx, uuidParam(event, 'id'), input)
  },
)
