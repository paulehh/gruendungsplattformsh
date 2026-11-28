import { modules } from '#gp/modules'
import { useEnv } from '../../../../../core/server/env'
import { notFound } from '../../../../../core/shared/errors'
import { todayKey } from '../../../../../core/shared/time'
import { buildFeed, resolveFeed, touchFeed } from '../../../services/calendar-feed'

/**
 * Personal iCal feed (`/api/crm/feed/<token>.ics`), polled by calendar apps
 * without a session. Unknown, revoked or no longer permitted tokens all
 * answer 404. The token is never logged.
 */
export default definePublicHandler({ rateKey: 'calendar-feed', limit: 30 }, async (event) => {
  const file = getRouterParam(event, 'file') ?? ''
  const token = file.endsWith('.ics') ? file.slice(0, -4) : ''
  const resolved = await resolveFeed(useDb(), modules, token)
  if (!resolved) throw notFound()

  const { ctx, feed } = resolved
  const appUrl = useEnv().APP_URL
  const now = new Date()
  const body = await withTenant(ctx.scope, async (db) => {
    await touchFeed(db, feed, now)
    return buildFeed(db, ctx, { appUrl, today: todayKey(now), now, host: new URL(appUrl).host })
  })
  setResponseHeaders(event, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="kalender.ics"',
    'Cache-Control': 'private, max-age=300',
    'Referrer-Policy': 'no-referrer',
  })
  return body
})
