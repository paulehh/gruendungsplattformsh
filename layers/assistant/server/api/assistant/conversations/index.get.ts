import { listConversations } from '../../../services/chat'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  ({ ctx, db }) => listConversations(db, ctx),
)
