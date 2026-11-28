import { useEnv } from '#layers/core/server/env'
import { getBriefingInfo } from '../../../../services/briefing'

/** What a briefing of this team may draw on: model, data classes, released areas. */
export default defineApiHandler(
  { module: 'assistant', access: 'assistant.briefing.use' },
  ({ event, ctx, db }) => getBriefingInfo(db, ctx, useEnv(), uuidParam(event, 'id')),
)
