import { deleteDeadline } from '../../../services/deadlines'

export default defineApiHandler(
  { module: 'ip', access: 'ip.right.manage' },
  async ({ event, ctx, db }) => {
    await deleteDeadline(db, ctx, uuidParam(event, 'id'))
    setResponseStatus(event, 204)
    return null
  },
)
