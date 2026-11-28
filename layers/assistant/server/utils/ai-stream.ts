import type { H3Event } from 'h3'
import { createEventStream } from 'h3'
import type { RequestContext } from '#layers/core/server/services/context'
import { logger } from '#layers/core/server/utils/logger'
import { DomainError } from '#layers/core/shared/errors'
import { ForbiddenError } from '#layers/core/shared/policy'

export interface AiStreamIo {
  /** Aborted when the client closes the connection (cancel, tab closed). */
  signal: AbortSignal
  /** Sends one event to the client. */
  send: (name: string, data: unknown) => void
}

/**
 * Runs an AI task and streams it as server-sent events: whatever `run` sends
 * (`delta`, …), then `done` with its result or `error` with a stable `{ code }`.
 * Validate the request BEFORE calling this – afterwards the status is 200.
 */
export function sendAiStream(
  event: H3Event,
  ctx: RequestContext,
  run: (io: AiStreamIo) => Promise<unknown>,
): Promise<void> {
  // `autoclose` listens on the request, which closes as soon as the body is read.
  const stream = createEventStream(event, { autoclose: false })
  const controller = new AbortController()
  event.node.res.on('close', () => controller.abort())
  const send = (name: string, data: unknown) =>
    stream.push({ event: name, data: JSON.stringify(data) })

  void (async () => {
    try {
      const result = await run({
        signal: controller.signal,
        send: (name, data) => void send(name, data),
      })
      await send('done', result)
    } catch (error) {
      let code = 'unknown'
      if (error instanceof DomainError) code = error.code
      else if (error instanceof ForbiddenError) code = 'forbidden'
      else
        logger.error('assistant.stream_failed', {
          organizationId: ctx.organization.id,
          error: (error as Error)?.name,
        })
      await send('error', { code })
    } finally {
      await stream.close()
    }
  })()

  return stream.send()
}
