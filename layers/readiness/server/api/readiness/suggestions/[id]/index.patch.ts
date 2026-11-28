import { suggestionUpdateSchema } from '../../../../../shared/types'
import { updateSuggestion } from '../../../../services/suggestions'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.suggestion.manage' },
  async ({ event, ctx, db }) => {
    const patch = await parseBody(event, suggestionUpdateSchema)
    return updateSuggestion(db, ctx, uuidParam(event, 'id'), patch)
  },
)
