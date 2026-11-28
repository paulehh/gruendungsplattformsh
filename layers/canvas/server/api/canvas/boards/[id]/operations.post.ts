import { operationsSchema } from '../../../../../shared/schemas'
import { applyBoardOperations } from '../../../../services/boards'
import { liveDocs } from '../../../../services/live'

/**
 * Applies canvas operations over HTTP. After the commit the new state goes
 * to an open realtime session, so connected browsers see the change.
 */
export default defineContextHandler(
  { module: 'canvas', access: 'canvas.board.edit' },
  async ({ event, ctx }) => {
    const boardId = uuidParam(event, 'id')
    const { operations } = await parseBody(event, operationsSchema)
    const result = await withTenant(ctx.scope, (db) =>
      applyBoardOperations(db, ctx, boardId, operations),
    )
    if (result.state) liveDocs.publish(boardId, result.state)
    return result.board
  },
)
