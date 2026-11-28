import { eq } from 'drizzle-orm'
import * as Y from 'yjs'
import type { Database } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { notFound } from '../../../core/shared/errors'
import { canvasBoard } from '../db/schema'
import { lockDoc, saveDoc } from './boards'
import type { RoomStore } from './rooms'

/**
 * Persistence of realtime rooms. Each call opens its own short transaction
 * bound to the board's organization (row level security applies).
 */
export function createRoomStore(getDb: () => Database): RoomStore {
  return {
    load: ({ boardId, organizationId }) =>
      withTenant(getDb(), { organizationId }, async (db) => {
        const [row] = await db
          .select({ state: canvasBoard.state })
          .from(canvasBoard)
          .where(eq(canvasBoard.id, boardId))
        if (!row) throw notFound('canvas_not_found')
        return row.state
      }),

    save: ({ boardId, organizationId }, doc, editorId) =>
      withTenant(getDb(), { organizationId, userId: editorId }, async (db) => {
        // Merge instead of overwrite: the stored state may hold HTTP changes.
        const stored = await lockDoc(db, boardId)
        Y.applyUpdate(stored, Y.encodeStateAsUpdate(doc))
        await saveDoc(db, boardId, stored, editorId)
      }),
  }
}
