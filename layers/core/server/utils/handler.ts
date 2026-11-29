import type { AppAction } from '#gp/modules'
import type { EventHandlerRequest, H3Event } from 'h3'
import { ZodError } from 'zod'
import type { z } from 'zod'
import { DomainError } from '../../shared/errors'
import { ForbiddenError } from '../../shared/policy'
import type { Tx } from '../db/client'

export interface HandlerOptions {
  /** Module the route belongs to; answers 404 if it is switched off. */
  module?: string
  /**
   * Capability the caller needs at all. Resource-level checks
   * (`ctx.authorize(action, { teamId })`) still belong in the handler.
   */
  access?: AppAction
}

interface ContextInput {
  event: H3Event
  ctx: AppContext
}

interface TenantInput extends ContextInput {
  /** Transaction bound to the caller's organization (row level security). */
  db: Tx
}

/** Translates domain and validation errors to HTTP errors (also for other handler wrappers). */
export function toHttpError(error: unknown): unknown {
  if (error instanceof ForbiddenError) {
    return createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      data: { code: 'forbidden', action: error.action },
    })
  }
  if (error instanceof ZodError) {
    return createError({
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
  if (error instanceof DomainError) {
    return createError({
      statusCode: error.status,
      statusMessage: error.code,
      data: { code: error.code, details: error.details },
    })
  }
  return error
}

/**
 * Authenticated handler WITHOUT an open transaction. Use it when the handler
 * waits on slow external calls (AI providers) and opens short transactions
 * itself via `withTenant(ctx.scope, ...)`.
 */
export function defineContextHandler<T>(
  options: HandlerOptions,
  handler: (input: ContextInput) => Promise<T> | T,
) {
  return defineEventHandler<EventHandlerRequest, Promise<T>>(async (event) => {
    try {
      const ctx = await requireContext(event)
      if (options.module && !ctx.isModuleEnabled(options.module)) {
        throw new DomainError('module_disabled', 404)
      }
      if (options.access && !ctx.canAccess(options.access)) {
        throw new ForbiddenError(options.access)
      }
      return await handler({ event, ctx })
    } catch (error) {
      throw toHttpError(error)
    }
  })
}

/**
 * Standard API handler: authenticated, module and capability checked, and
 * running inside ONE transaction that is bound to the caller's organization.
 */
export function defineApiHandler<T>(
  options: HandlerOptions,
  handler: (input: TenantInput) => Promise<T> | T,
) {
  return defineContextHandler(options, ({ event, ctx }) =>
    withTenant(ctx.scope, async (db) => handler({ event, ctx, db })),
  )
}

/**
 * Handler for the few endpoints that work WITHOUT a session (accepting an
 * invitation, calendar feeds). Rate limited per client address; errors are
 * translated to HTTP the same way `defineApiHandler` does it. The handler
 * must find the organization itself and open its own tenant transaction.
 */
export function definePublicHandler<T>(
  options: { rateKey: string; limit: number },
  handler: (event: H3Event) => Promise<T> | T,
) {
  return defineEventHandler<EventHandlerRequest, Promise<T>>(async (event) => {
    try {
      // X-Forwarded-For holds the checked client address (middleware/01.client-ip.ts).
      const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
      assertRateLimit(`${options.rateKey}:${ip}`, options.limit)
      return await handler(event)
    } catch (error) {
      throw toHttpError(error)
    }
  })
}

/** Validates the JSON body with a Zod schema (400 `validation_failed`). */
export async function parseBody<S extends z.ZodType>(
  event: H3Event,
  schema: S,
): Promise<z.output<S>> {
  return schema.parse(await readBody(event))
}

/** Validates query parameters with a Zod schema. */
export function parseQuery<S extends z.ZodType>(event: H3Event, schema: S): z.output<S> {
  return schema.parse(getQuery(event))
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Reads a route parameter that must be a UUID (404 otherwise). */
export function uuidParam(event: H3Event, name: string): string {
  const value = getRouterParam(event, name)
  if (!value || !UUID.test(value)) throw new DomainError('not_found', 404)
  return value
}
