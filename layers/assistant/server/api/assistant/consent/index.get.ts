import { listConsentOverview } from '../../../services/settings'

/** Opt-in state of every team the caller may see. */
export default defineApiHandler(
  { module: 'assistant', access: 'assistant.consent.read' },
  ({ ctx, db }) => listConsentOverview(db, ctx),
)
