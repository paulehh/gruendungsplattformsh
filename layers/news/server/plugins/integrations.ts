import { registerCalendarSource } from '#layers/crm/server/services/calendar-sources'
import { newsCalendarSource } from '../services/integrations'

/** Deadlines of funding calls in the CRM calendar and the iCal feed. */
export default defineNitroPlugin(() => {
  registerCalendarSource(newsCalendarSource)
})
