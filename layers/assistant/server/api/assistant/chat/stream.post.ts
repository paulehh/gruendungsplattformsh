import { useEnv } from '#layers/core/server/env'
import { DomainError } from '#layers/core/shared/errors'
import { ForbiddenError } from '#layers/core/shared/policy'
import { chatRequestSchema } from '../../../../shared/types'
import { chat } from '../../../services/chat'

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

    // `autoclose` listens on the request, which closes as soon as the body is read.
    const stream = createEventStream(event, { autoclose: false })
    const controller = new AbortController()
    event.node.res.on('close', () => controller.abort())
    const push = (name: string, data: unknown) =>
      stream.push({ event: name, data: JSON.stringify(data) })

    void (async () => {
      try {
        const result = await chat(useDb(), ctx, env, input, {
          signal: controller.signal,
          onStart: (start) => void push('start', start),
          onText: (text) => void push('delta', { text }),
        })
        await push('done', result.assistant)
      } catch (error) {
        let code = 'unknown'
        if (error instanceof DomainError) code = error.code
        else if (error instanceof ForbiddenError) code = 'forbidden'
        else
          logger.error('assistant.chat.stream_failed', {
            organizationId: ctx.organization.id,
            error: (error as Error)?.name,
          })
        await push('error', { code })
      } finally {
        await stream.close()
      }
    })()

    return stream.send()
  },
)
