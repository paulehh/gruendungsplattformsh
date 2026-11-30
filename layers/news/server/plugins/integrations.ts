import { registerAiSearchSource } from '#layers/assistant/server/services/search-sources'
import { registerCalendarSource } from '#layers/crm/server/services/calendar-sources'
import { newsAiSearchSource } from '../services/ai-search'
import { newsCalendarSource } from '../services/integrations'

/**
 * Deadlines of funding calls in the CRM calendar and the iCal feed; funding
 * calls as a source of the chat assistant.
 */
export default defineNitroPlugin(() => {
  registerCalendarSource(newsCalendarSource)
  registerAiSearchSource(newsAiSearchSource)
})
