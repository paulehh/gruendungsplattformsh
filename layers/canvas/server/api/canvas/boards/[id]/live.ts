import { useEnv } from '../../../../../../core/server/env'
import { DomainError } from '../../../../../../core/shared/errors'
import { ForbiddenError } from '../../../../../../core/shared/policy'
import {
  CLOSE_FORBIDDEN,
  CLOSE_INVALID,
  CLOSE_NOT_FOUND,
  CLOSE_UNAUTHENTICATED,
} from '../../../../../shared/protocol'
import { requireBoard } from '../../../../services/boards'
import type { RevalidateResult } from '../../../../services/rooms'

/**
 * WebSocket of the realtime canvas. The handshake carries the session
 * cookie; rights are checked here and periodically by the room manager.
 * Refusals are sent as close codes after the upgrade, because browsers do
 * not expose the HTTP status of a failed handshake – except for foreign
 * origins (cross-site WebSocket hijacking), which are refused outright.
 */

const PATH =
  /^\/api\/canvas\/boards\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/live$/i

interface LiveAccess {
  boardId: string
  organizationId: string
  userId: string
  name: string
  canEdit: boolean
}

interface LiveContext {
  access: LiveAccess | number
  cookie: string
}

async function check(cookie: string, boardId: string): Promise<LiveAccess | number> {
  const ctx = await resolveContextFromHeaders(new Headers({ cookie }))
  if (!ctx) return CLOSE_UNAUTHENTICATED
  if (ctx === 'no_membership') return CLOSE_FORBIDDEN
  if (!ctx.isModuleEnabled('canvas')) return CLOSE_NOT_FOUND
  try {
    const board = await withTenant(ctx.scope, (db) =>
      requireBoard(db, ctx, boardId, 'canvas.board.read'),
    )
    return {
      boardId,
      organizationId: board.organizationId,
      userId: ctx.user.id,
      name: ctx.user.name,
      canEdit: ctx.can('canvas.board.edit', { teamId: board.teamId }),
    }
  } catch (error) {
    if (error instanceof ForbiddenError) return CLOSE_FORBIDDEN
    if (error instanceof DomainError && error.status === 404) return CLOSE_NOT_FOUND
    throw error
  }
}

function sameOrigin(origin: string, headers: Headers): boolean {
  try {
    const { host } = new URL(origin)
    return host === headers.get('host') || new URL(useEnv().APP_URL).host === host
  } catch {
    return false
  }
}

export default defineWebSocketHandler({
  async upgrade(request) {
    const boardId = PATH.exec(new URL(request.url).pathname)?.[1]?.toLowerCase()
    if (!boardId) return new Response(null, { status: 404 })
    const origin = request.headers.get('origin')
    if (origin && !sameOrigin(origin, request.headers)) {
      return new Response(null, { status: 403 })
    }
    const cookie = request.headers.get('cookie') ?? ''
    let access: LiveAccess | number
    try {
      access = await check(cookie, boardId)
    } catch {
      access = 1011 // internal error – the client retries
    }
    const context: LiveContext = { access, cookie }
    request.context.live = context
  },

  open(peer) {
    const context = peer.context.live as LiveContext | undefined
    if (!context) return peer.close(CLOSE_INVALID)
    const { access, cookie } = context
    if (typeof access === 'number') return peer.close(access)
    void useCanvasRooms().join(
      { boardId: access.boardId, organizationId: access.organizationId },
      {
        id: peer.id,
        userId: access.userId,
        name: access.name,
        canEdit: access.canEdit,
        send: (data) => {
          try {
            peer.send(data)
          } catch {
            // Connection already gone; `close` cleans up.
          }
        },
        close: (code, reason) => peer.close(code, reason),
        revalidate: async (): Promise<RevalidateResult> => {
          const now = await check(cookie, access.boardId)
          if (typeof now === 'number') return { close: now }
          // Another organization selected in the meantime: reconnect from scratch.
          if (now.userId !== access.userId || now.organizationId !== access.organizationId) {
            return { close: CLOSE_FORBIDDEN }
          }
          return { canEdit: now.canEdit }
        },
      },
    )
  },

  message(peer, message) {
    useCanvasRooms().receive(peer.id, message.uint8Array())
  },

  close(peer) {
    useCanvasRooms().leave(peer.id)
  },

  error(peer) {
    useCanvasRooms().leave(peer.id)
  },
})
