import { and, eq, sql } from 'drizzle-orm'
import type { Database, Tx } from '../../../core/server/db/client'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { createToken, hashToken } from '../../../core/server/services/users'
import type { ModuleDefinition } from '../../../core/shared/modules'
import { user } from '../../../core/server/db/schema'
import { localized } from '../../../core/shared/locale'
import { fill } from '../../../core/shared/text'
import { addDays, zonedDayKey } from '../../../core/shared/time'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { CalendarFeedCreatedDto, CalendarFeedStatusDto } from '../../shared/schemas'
import { crmCalendarFeed } from '../db/schema'
import { listAppointments } from './appointments'
import { listCalendarEntries } from './calendar-sources'
import type { IcsEvent } from './ical'
import { buildCalendar } from './ical'

/**
 * Personal iCal feed: a secret URL that calendar apps poll without a
 * session. The feed is built with the person's own request context, so it
 * contains exactly what they may see in the calendar – and nothing once
 * their membership is deactivated or the feed is revoked.
 */
export const FEED_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
/** Days before today and after today that the feed covers. */
export const FEED_PAST_DAYS = 90
export const FEED_FUTURE_DAYS = 400

const SUBSCRIBE = 'crm.calendar.subscribe'
const texts = localized({ de, en })

export async function getFeedStatus(db: Tx, ctx: RequestContext): Promise<CalendarFeedStatusDto> {
  ctx.authorize(SUBSCRIBE, { userId: ctx.user.id })
  const [row] = await db
    .select({ createdAt: crmCalendarFeed.createdAt, lastUsedAt: crmCalendarFeed.lastUsedAt })
    .from(crmCalendarFeed)
    .where(
      and(
        eq(crmCalendarFeed.organizationId, ctx.organization.id),
        eq(crmCalendarFeed.userId, ctx.user.id),
      ),
    )
  return {
    active: Boolean(row),
    createdAt: row?.createdAt.toISOString() ?? null,
    lastUsedAt: row?.lastUsedAt?.toISOString() ?? null,
  }
}

/** Creates the feed or replaces it – the previous URL stops working at once. */
export async function createFeed(
  db: Tx,
  ctx: RequestContext,
  appUrl: string,
): Promise<CalendarFeedCreatedDto> {
  ctx.authorize(SUBSCRIBE, { userId: ctx.user.id })
  const { token, hash } = createToken()
  const [row] = await db
    .insert(crmCalendarFeed)
    .values({
      organizationId: ctx.organization.id,
      userId: ctx.user.id,
      tokenHash: hash,
    })
    .onConflictDoUpdate({
      target: [crmCalendarFeed.organizationId, crmCalendarFeed.userId],
      set: { tokenHash: hash, createdAt: new Date(), lastUsedAt: null },
    })
    .returning({ id: crmCalendarFeed.id, createdAt: crmCalendarFeed.createdAt })
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'crm.calendar_feed.created',
    entityType: 'crm_calendar_feed',
    entityId: row!.id,
  })
  return { url: `${appUrl}/api/crm/feed/${token}.ics`, createdAt: row!.createdAt.toISOString() }
}

export async function revokeFeed(db: Tx, ctx: RequestContext): Promise<void> {
  ctx.authorize(SUBSCRIBE, { userId: ctx.user.id })
  const deleted = await db
    .delete(crmCalendarFeed)
    .where(
      and(
        eq(crmCalendarFeed.organizationId, ctx.organization.id),
        eq(crmCalendarFeed.userId, ctx.user.id),
      ),
    )
    .returning({ id: crmCalendarFeed.id })
  if (deleted[0]) {
    await recordAudit(db, {
      organizationId: ctx.organization.id,
      actorId: ctx.user.id,
      action: 'crm.calendar_feed.revoked',
      entityType: 'crm_calendar_feed',
      entityId: deleted[0].id,
    })
  }
}

/**
 * Finds the feed for a token hash. The transaction knows neither the
 * organization nor the user; the token lookup policy reveals only the one
 * matching row.
 */
export async function findFeed(
  db: Database,
  tokenHash: string,
): Promise<{ id: string; organizationId: string; userId: string; lastUsedAt: Date | null } | null> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.org_id', '', true), set_config('app.user_id', '', true), set_config('app.feed_token_hash', ${tokenHash}, true)`,
    )
    const [row] = await tx
      .select({
        id: crmCalendarFeed.id,
        organizationId: crmCalendarFeed.organizationId,
        userId: crmCalendarFeed.userId,
        lastUsedAt: crmCalendarFeed.lastUsedAt,
      })
      .from(crmCalendarFeed)
      .where(eq(crmCalendarFeed.tokenHash, tokenHash))
    return row ?? null
  })
}

/**
 * Resolves a feed token to the feed and the request context of its owner –
 * or `null` when the token is unknown, the membership is no longer active or
 * the person may no longer subscribe. Callers answer 404 in every such case.
 */
export async function resolveFeed(
  db: Database,
  modules: readonly ModuleDefinition[],
  token: string,
): Promise<{
  feed: { id: string; lastUsedAt: Date | null }
  ctx: RequestContext
} | null> {
  if (!FEED_TOKEN_PATTERN.test(token)) return null
  const feed = await findFeed(db, hashToken(token))
  if (!feed) return null
  const [owner] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, feed.userId))
  if (!owner) return null
  const ctx = await buildContext(db, modules, owner, feed.organizationId)
  // An inactive membership falls back to another organization – not this feed's.
  if (ctx === 'no_membership' || ctx.organization.id !== feed.organizationId) return null
  if (!ctx.isModuleEnabled('crm') || !ctx.can(SUBSCRIBE, { userId: owner.id })) return null
  return { feed, ctx }
}

/** Remembers when the feed was last fetched (at most once an hour). */
export async function touchFeed(
  db: Tx,
  feed: { id: string; lastUsedAt: Date | null },
  now: Date,
): Promise<void> {
  if (feed.lastUsedAt && now.getTime() - feed.lastUsedAt.getTime() < 3_600_000) return
  await db.update(crmCalendarFeed).set({ lastUsedAt: now }).where(eq(crmCalendarFeed.id, feed.id))
}

/**
 * The feed content: appointments (title, time, location – no descriptions)
 * and the entries of other modules, from FEED_PAST_DAYS ago to
 * FEED_FUTURE_DAYS ahead.
 */
export async function buildFeed(
  db: Tx,
  ctx: RequestContext,
  options: { appUrl: string; today: string; now: Date; host: string },
): Promise<string> {
  const range = {
    from: addDays(options.today, -FEED_PAST_DAYS),
    to: addDays(options.today, FEED_FUTURE_DAYS),
  }
  const appointments = ctx.canAccess('crm.appointment.read')
    ? await listAppointments(db, ctx, { ...range, limit: 500 })
    : []
  const entries = await listCalendarEntries(db, ctx, range)

  const events: IcsEvent[] = [
    ...appointments.map((appointment) => ({
      uid: `appointment-${appointment.id}@${options.host}`,
      summary: appointment.teamName
        ? `${appointment.title} (${appointment.teamName})`
        : appointment.title,
      start: new Date(appointment.startsAt),
      end: appointment.endsAt ? new Date(appointment.endsAt) : null,
      location: appointment.location,
      url: `${options.appUrl}/kalender?monat=${zonedDayKey(appointment.startsAt).slice(0, 7)}`,
    })),
    ...entries.map((entry) => ({
      uid: `${entry.id}@${options.host}`,
      summary: entry.feedSummary,
      start: entry.date,
      url: `${options.appUrl}${entry.to}`,
    })),
  ]
  return buildCalendar({
    // In the language of the feed's owner (M7).
    name: fill(texts(ctx.locale).crm.feed.calendarName, { organization: ctx.organization.name }),
    events,
    now: options.now,
  })
}
