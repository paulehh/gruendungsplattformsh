import { createBoard } from '../../../../services/boards'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.edit' },
  async ({ event, ctx, db }) => {
    const board = await createBoard(db, ctx, uuidParam(event, 'teamId'))
    setResponseStatus(event, 201)
    return board
  },
)
