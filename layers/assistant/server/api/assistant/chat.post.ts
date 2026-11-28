import { useEnv } from '#layers/core/server/env'
import { chatRequestSchema } from '../../../shared/types'
import { chat } from '../../services/chat'

/**
 * One chat turn. Runs without an open transaction because the model call can
 * take long; the service opens short tenant transactions itself.
 */
export default defineContextHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  async ({ event, ctx }) => {
    const env = useEnv()
    assertRateLimit(`ai:${ctx.user.id}`, env.AI_RATE_LIMIT_MAX)
    const input = await parseBody(event, chatRequestSchema)
    return chat(useDb(), ctx, env, input)
  },
)
