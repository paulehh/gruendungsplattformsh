import type { AppAction } from '#gp/modules'
import { modules } from '#gp/modules'
import type { H3Event } from 'h3'
import type { RequestContext } from '../services/context'
import { buildContext } from '../services/context'

export type AppContext = RequestContext<AppAction>

const ORG_COOKIE = 'gp_org'

/**
 * Resolves the signed-in user and their organization for this request.
 * Returns `null` when nobody is signed in. Cached per request.
 */
export async function resolveContext(event: H3Event): Promise<AppContext | null> {
  if (event.context.gp !== undefined) return event.context.gp as AppContext | null

  const session = await useAuth().api.getSession({ headers: event.headers })
  if (!session) {
    event.context.gp = null
    return null
  }
  const result = await buildContext<AppAction>(
    useDb(),
    modules,
    { id: session.user.id, name: session.user.name, email: session.user.email },
    getCookie(event, ORG_COOKIE),
  )
  if (result === 'no_membership') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      data: { code: 'no_membership' },
    })
  }
  event.context.gp = result
  return result
}

/** Like `resolveContext`, but answers 401 when nobody is signed in. */
export async function requireContext(event: H3Event): Promise<AppContext> {
  const ctx = await resolveContext(event)
  if (!ctx) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      data: { code: 'unauthenticated' },
    })
  }
  return ctx
}

export function useModuleDefinitions() {
  return modules
}
