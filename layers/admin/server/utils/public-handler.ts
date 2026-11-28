import type { EventHandlerRequest, H3Event } from 'h3'
import { ZodError } from 'zod'
import { DomainError } from '../../../core/shared/errors'

/**
 * Handler for the few endpoints that work WITHOUT a session (accepting an
 * invitation). Rate limited per client address; domain errors are translated
 * to HTTP the same way `defineApiHandler` does it.
 */
export function defineAdminPublicHandler<T>(
  options: { rateKey: string; limit: number },
  handler: (event: H3Event) => Promise<T> | T,
) {
  return defineEventHandler<EventHandlerRequest, Promise<T>>(async (event) => {
    try {
      assertRateLimit(`${options.rateKey}:${getRequestIP(event) ?? 'unknown'}`, options.limit)
      return await handler(event)
    } catch (error) {
      if (error instanceof DomainError) {
        throw createError({
          statusCode: error.status,
          statusMessage: error.code,
          data: { code: error.code },
        })
      }
      if (error instanceof ZodError) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Bad Request',
          data: {
            code: 'validation_failed',
            issues: error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          },
        })
      }
      throw error
    }
  })
}
