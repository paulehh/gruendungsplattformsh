import { and, eq, isNotNull, sql } from 'drizzle-orm'
import type { CalendarSource } from '../../../crm/server/services/calendar-sources'
import { fill } from '../../../core/shared/text'
import { localized } from '../../../core/shared/locale'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { newsItem } from '../db/schema'
import { listSharedDeadlines } from './shares'

/** The iCal feed is read without the app: summaries in the language of its owner (M7). */
const texts = localized({ de, en })

/**
 * Deadlines of funding calls in the CRM calendar and the personal iCal feed.
 * The advisory team sees every curated call once (no team); founders – and
 * the team view of the calendar – see the calls forwarded to the team.
 * Registered by `server/plugins/integrations.ts`.
 */
export const newsCalendarSource: CalendarSource = {
  id: 'news.deadlines',
  moduleId: 'news',
  async list(db, ctx, range) {
    if (!range.teamId && ctx.canAccess('news.item.read')) {
      const rows = await db
        .select({ id: newsItem.id, title: newsItem.title, deadline: newsItem.deadline })
        .from(newsItem)
        .where(
          and(
            eq(newsItem.status, 'curated'),
            isNotNull(newsItem.deadline),
            sql`${newsItem.deadline} between ${range.from} and ${range.to}`,
          ),
        )
        .orderBy(newsItem.deadline, newsItem.id)
      return rows.map((row) => ({
        id: `news-deadline-${row.id}`,
        sourceId: 'news.deadlines',
        date: row.deadline!,
        title: row.title,
        labelKey: 'news.calendar.entry',
        feedSummary: fill(texts(ctx.locale).news.calendar.feedSummary, { title: row.title }),
        icon: 'newspaper',
        teamId: null,
        teamName: null,
        to: '/news?status=curated',
        done: false,
      }))
    }
    if (!ctx.canAccess('news.share.read')) return []
    const shared = await listSharedDeadlines(db, ctx, range)
    return shared.map((row) => ({
      id: `news-share-${row.shareId}`,
      sourceId: 'news.deadlines',
      date: row.deadline,
      title: row.title,
      labelKey: 'news.calendar.entry',
      feedSummary: fill(texts(ctx.locale).news.calendar.feedSummaryTeam, {
        title: row.title,
        team: row.teamName,
      }),
      icon: 'newspaper',
      teamId: row.teamId,
      teamName: row.teamName,
      to: '/news',
      done: false,
    }))
  },
}
