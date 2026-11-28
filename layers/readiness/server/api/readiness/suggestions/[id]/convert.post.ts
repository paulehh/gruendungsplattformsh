import { suggestionConvertSchema } from '../../../../../shared/types'
import { convertSuggestion } from '../../../../services/suggestions'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.suggestion.manage' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, suggestionConvertSchema)
    return convertSuggestion(db, ctx, uuidParam(event, 'id'), input)
  },
)
