import { useEnv } from '#layers/core/server/env'
import { getAssistantStatus } from '../../services/settings'

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  ({ ctx, db }) => getAssistantStatus(db, ctx, useEnv()),
)
