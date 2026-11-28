import { listSuggestions } from '../../../../services/suggestions'

export default defineApiHandler(
  { module: 'readiness', access: 'readiness.suggestion.read' },
  ({ event, ctx, db }) => listSuggestions(db, ctx, uuidParam(event, 'teamId')),
)
