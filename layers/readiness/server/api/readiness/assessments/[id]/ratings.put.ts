import { ratingsSaveSchema } from '../../../../../shared/types'
import { saveRatings } from '../../../../services/rounds'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.status.read' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, ratingsSaveSchema)
    await saveRatings(db, ctx, uuidParam(event, 'id'), input)
    return { ok: true }
  },
)
