import { versionCreateSchema } from '../../../../../shared/schemas'
import { createVersion } from '../../../../services/versions'

export default defineApiHandler(
  { module: 'canvas', access: 'canvas.board.edit' },
  async ({ event, ctx, db }) => {
    const { name } = await parseBody(event, versionCreateSchema)
    const version = await createVersion(db, ctx, uuidParam(event, 'id'), name)
    setResponseStatus(event, 201)
    return version
  },
)
