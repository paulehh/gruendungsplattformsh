import { getConversation } from '../../../services/chat'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  ({ event, ctx, db }) => getConversation(db, ctx, uuidParam(event, 'id')),
)
