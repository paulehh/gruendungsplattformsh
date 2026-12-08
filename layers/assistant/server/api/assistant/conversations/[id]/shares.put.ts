import { shareUpdateSchema } from '../../../../../shared/types'
import { setConversationShares } from '../../../../services/conversation-shares'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.conversation.share' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, shareUpdateSchema)
    const sharedWith = await setConversationShares(db, ctx, uuidParam(event, 'id'), input.audiences)
    return { sharedWith }
  },
)
