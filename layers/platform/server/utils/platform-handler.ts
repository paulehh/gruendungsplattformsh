import type { EventHandlerRequest, H3Event } from 'h3'
import { DomainError } from '../../../core/shared/errors'
import type { PlatformActor } from '../services/organizations'
import { loadPlatformActor } from '../services/organizations'

interface PlatformInput {
  event: H3Event
  actor: PlatformActor
}

/**
 * Handler of the platform area (I8, ADR 0024): signed in, platform operator
 * (404 for everybody else – the area does not exist for them) and, unless
 * `twoFactor: false`, the two-factor sign-in switched on. No organization
 * context: the services open the tenant transaction of the organization
 * they change.
 */
export function definePlatformHandler<T>(
  options: { twoFactor?: boolean },
  handler: (input: PlatformInput) => Promise<T> | T,
) {
  return defineEventHandler<EventHandlerRequest, Promise<T>>(async (event) => {
    try {
      const session = await useAuth().api.getSession({ headers: event.headers })
      if (!session) {
        throw createError({
          statusCode: 401,
          statusMessage: 'Unauthorized',
          data: { code: 'unauthenticated' },
        })
      }
      const actor = await loadPlatformActor(useDb(), session.user.id)
      if (!actor) throw new DomainError('not_found', 404)
      if (options.twoFactor !== false && !actor.twoFactorEnabled) {
        throw new DomainError('platform_two_factor_required', 403)
      }
      return await handler({ event, actor })
    } catch (error) {
      throw toHttpError(error)
    }
  })
}
