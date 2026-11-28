import { useEnv } from '../../../../../core/server/env'
import { createFeed } from '../../../services/calendar-feed'

/** Creates (or renews) the personal calendar link. The URL is only returned here. */
export default defineApiHandler(
  { module: 'crm', access: 'crm.calendar.subscribe' },
  async ({ event, ctx, db }) => {
    const feed = await createFeed(db, ctx, useEnv().APP_URL)
    setResponseStatus(event, 201)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return feed
  },
)
