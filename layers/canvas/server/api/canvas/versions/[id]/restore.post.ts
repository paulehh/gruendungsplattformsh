import { liveDocs } from '../../../../services/live'
import { restoreVersion } from '../../../../services/versions'

/** Restores a version; open realtime sessions receive the new state after the commit. */
export default defineContextHandler(
  { module: 'canvas', access: 'canvas.board.edit' },
  async ({ event, ctx }) => {
    const result = await withTenant(ctx.scope, (db) =>
      restoreVersion(db, ctx, uuidParam(event, 'id')),
    )
    if (result.state) liveDocs.publish(result.board.id, result.state)
    liveDocs.notify(result.board.id, { type: 'restored' })
    return { board: result.board, backup: result.backup }
  },
)
