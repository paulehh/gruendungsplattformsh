import { useEnv } from '#layers/core/server/env'
import { chatRequestSchema } from '../../../../shared/types'
import { chat } from '../../../services/chat'
import { sendAiStream } from '../../../utils/ai-stream'

/**
 * One chat turn as server-sent events, so the answer appears while the model
 * writes it. Events: `start` ({ conversationId, user }), `delta` ({ text }),
 * `done` (the stored answer) or `error` ({ code }).
 *
 * Closing the connection cancels the model call; what was written until then
 * is stored as a cancelled answer. Errors before the stream starts (rate
 * limit, validation) are plain HTTP errors like everywhere else.
 */
export default defineContextHandler(
  { module: 'assistant', access: 'assistant.chat.use' },
  async ({ event, ctx }) => {
    const env = useEnv()
    assertRateLimit(`ai:${ctx.user.id}`, env.AI_RATE_LIMIT_MAX)
    const input = await parseBody(event, chatRequestSchema)
    return sendAiStream(event, ctx, async ({ signal, send }) => {
      const result = await chat(useDb(), ctx, env, input, {
        signal,
        onStart: (start) => send('start', start),
        onText: (text) => send('delta', { text }),
      })
      return result.assistant
    })
  },
)
