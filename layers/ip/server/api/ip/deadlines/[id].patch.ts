import { deadlineUpdateSchema } from '../../../../shared/schemas'
import { updateDeadline } from '../../../services/deadlines'

export default defineApiHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx, db }) =>
    updateDeadline(db, ctx, uuidParam(event, 'id'), await parseBody(event, deadlineUpdateSchema)),
)
