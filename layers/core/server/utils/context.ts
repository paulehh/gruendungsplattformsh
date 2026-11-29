import type { AppAction } from '#gp/modules'
import { modules } from '#gp/modules'
import type { H3Event } from 'h3'
import { withUser } from '../db/client'
import type { RequestContext } from '../services/context'
import { buildContext } from '../services/context'
import { isPlatformOperator } from '../services/platform-operators'

export type AppContext = RequestContext<AppAction>

/** Preferred organization of a person with several memberships (I7); checked on every request. */
export const ORG_COOKIE = 'gp_org'

function readCookie(headers: Headers, name: string): string | undefined {
  for (const part of (headers.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return decodeURIComponent(value.join('='))
  }
  return undefined
}

/**
 * Resolves the signed-in user and their organization from request headers
 * (session and organization cookie). Used for requests that are not regular
 * H3 events, e.g. the handshake of a WebSocket. `null`: nobody signed in.
 */
export async function resolveContextFromHeaders(
  headers: Headers,
): Promise<AppContext | 'no_membership' | null> {
  const session = await useAuth().api.getSession({ headers })
  if (!session) return null
  return buildContext<AppAction>(
    useDb(),
    modules,
    { id: session.user.id, name: session.user.name, email: session.user.email },
    readCookie(headers, ORG_COOKIE),
  )
}

/**
 * Resolves the signed-in user and their organization for this request.
 * Returns `null` when nobody is signed in. Cached per request.
 */
export async function resolveContext(event: H3Event): Promise<AppContext | null> {
  if (event.context.gp !== undefined) return event.context.gp as AppContext | null

  const result = await resolveContextFromHeaders(event.headers)
  if (result === 'no_membership') {
    // Platform operators need no membership: the sign-in continues on /plattform (I8).
    const session = await useAuth().api.getSession({ headers: event.headers })
    const platform = session
      ? await withUser(useDb(), session.user.id, (tx) => isPlatformOperator(tx, session.user.id))
      : false
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      data: { code: 'no_membership', platform },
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
