import { getFeedStatus } from '../../../services/calendar-feed'

export default defineApiHandler(
  { module: 'crm', access: 'crm.calendar.subscribe' },
  ({ ctx, db }) => getFeedStatus(db, ctx),
)
