import { registerAiContextSource } from '#layers/assistant/server/services/context-sources'
import { registerCalendarSource } from '#layers/crm/server/services/calendar-sources'
import { registerDigestSource } from '#layers/crm/server/services/digest'
import { registerDimensionHintSource } from '#layers/readiness/server/services/dimension-hints'
import {
  ipAiContextSource,
  ipCalendarSource,
  ipDigestSource,
  ipDimensionHintSource,
} from '../services/integrations'

/**
 * Registers the IP sources at the extension points of other modules:
 * deadlines in the CRM calendar and iCal feed, a hint in the readiness
 * comparison, context for the AI assistant and the weekly digest.
 */
export default defineNitroPlugin(() => {
  registerCalendarSource(ipCalendarSource)
  registerDimensionHintSource(ipDimensionHintSource)
  registerAiContextSource(ipAiContextSource)
  registerDigestSource(ipDigestSource)
})
