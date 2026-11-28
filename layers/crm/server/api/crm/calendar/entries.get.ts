import { calendarEntryQuerySchema } from '../../../../shared/schemas'
import { listCalendarEntries } from '../../../services/calendar-sources'

/** Dates of other modules (e.g. deadlines of industrial property rights) for the calendar. */
export default defineApiHandler(
  { module: 'crm', access: 'crm.appointment.read' },
  ({ event, ctx, db }) => listCalendarEntries(db, ctx, parseQuery(event, calendarEntryQuerySchema)),
)
