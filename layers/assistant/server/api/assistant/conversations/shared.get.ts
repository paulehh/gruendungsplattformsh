import { listSharedWithMe } from '../../../services/conversation-shares'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  ({ ctx, db }) => listSharedWithMe(db, ctx),
)
