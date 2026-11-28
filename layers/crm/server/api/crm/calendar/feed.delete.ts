import { revokeFeed } from '../../../services/calendar-feed'

export default defineApiHandler(
  { module: 'crm', access: 'crm.calendar.subscribe' },
  async ({ event, ctx, db }) => {
    await revokeFeed(db, ctx)
    setResponseStatus(event, 204)
    return null
  },
)
