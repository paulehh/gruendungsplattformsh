import { and, desc, exists, gte, inArray, isNull, or, sql, eq, asc } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { teamCondition } from '../../../core/server/services/teams'
import { todayKey } from '../../../core/shared/time'
import type { AiSearchHit, AiSearchSource } from '../../../assistant/server/services/search-sources'
import { questionToOrQuery } from '../../../knowledge/shared/search-terms'
import { newsItem, newsShare } from '../db/schema'

/** Weak matches (a single shared word) are noise for OR-combined questions. */
const MIN_SCORE = 0.05

/**
 * Funding calls for the chat assistant: curated items whose deadline has not
 * passed, found by the words of the question. The advisory team finds every
 * curated item, founders only the items forwarded to their own team – the
 * same as on /news. Public information (`knowledge`), so no team opt-in.
 * The team of the conversation sees an item only once it was forwarded to it
 * (`visibleTo`, H18). Registered by `server/plugins/integrations.ts`.
 */
export const newsAiSearchSource: AiSearchSource = {
  id: 'news.items',
  moduleId: 'news',
  dataClass: 'knowledge',
  search: (db, ctx, query) => searchNewsForQuestion(db, ctx, query),
}

export async function searchNewsForQuestion(
  db: Tx,
  ctx: RequestContext,
  query: { question: string; limit: number; teamId?: string | null; today?: string },
): Promise<AiSearchHit[]> {
  const orQuery = questionToOrQuery(query.question)
  if (!orQuery) return []
  const visible = visibleItems(db, ctx)
  if (!visible) return []

  const document = sql`to_tsvector('german', ${newsItem.title} || ' ' || ${newsItem.summary} || ' ' || ${newsItem.excerpt})`
  const tsQuery = sql`websearch_to_tsquery('german', ${orQuery})`
  // Normalization 32 maps the rank to 0…1, as in the knowledge base.
  const score = sql<number>`ts_rank_cd(${document}, ${tsQuery}, 32)`
  const today = query.today ?? todayKey()
  const teamId = query.teamId ?? null
  const sharedWithTeam = teamId
    ? exists(
        db
          .select({ id: newsShare.id })
          .from(newsShare)
          .where(and(eq(newsShare.itemId, newsItem.id), eq(newsShare.teamId, teamId))),
      )
    : sql`false`

  const rows = await db
    .select({
      id: newsItem.id,
      title: newsItem.title,
      url: newsItem.url,
      summary: newsItem.summary,
      excerpt: newsItem.excerpt,
      deadline: newsItem.deadline,
      sharedWithTeam: sql<boolean>`${sharedWithTeam}`,
      score,
    })
    .from(newsItem)
    .where(
      and(
        eq(newsItem.status, 'curated'),
        or(isNull(newsItem.deadline), gte(newsItem.deadline, today)),
        sql`${document} @@ ${tsQuery}`,
        sql`${score} >= ${MIN_SCORE}`,
        visible === 'all' ? undefined : visible,
      ),
    )
    .orderBy(desc(score), asc(newsItem.id))
    .limit(query.limit)

  return rows.map((row) => ({
    ref: { type: 'news_item', id: row.id },
    title: `Förderhinweis: ${row.title}`,
    text: [
      row.summary || row.excerpt,
      row.deadline ? `Frist: ${germanDay(row.deadline)}` : 'Frist: keine angegeben',
    ]
      .filter(Boolean)
      .join('\n'),
    // Only web addresses become links; anything else leads to the news page.
    href: /^https?:\/\//i.test(row.url) ? row.url : '/news',
    visibleTo: row.sharedWithTeam ? ['team', 'advisory'] : ['advisory'],
  }))
}

/** `'all'` for the advisory team, a condition for founders, `null` for nobody. */
function visibleItems(db: Tx, ctx: RequestContext) {
  if (ctx.canAccess('news.item.read')) return 'all' as const
  if (!ctx.canAccess('news.share.read')) return null
  const scope = ctx.teamScope('news.share.read')
  return inArray(
    newsItem.id,
    db
      .select({ id: newsShare.itemId })
      .from(newsShare)
      .where(teamCondition(scope, newsShare.teamId)),
  )
}

function germanDay(day: string): string {
  const [year, month, date] = day.split('-')
  return `${date}.${month}.${year}`
}
