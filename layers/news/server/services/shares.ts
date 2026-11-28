import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import { notFound } from '../../../core/shared/errors'
import type { NewsItemDto, SharedNewsDto, shareCreateSchema } from '../../shared/schemas'
import { newsItem, newsShare } from '../db/schema'
import { getItem, loadItem } from './items'

/**
 * Forwards an item to founding teams with a note. Forwarding takes the item
 * over (curated); forwarding again to the same team updates the note.
 */
export async function shareItem(
  db: Tx,
  ctx: RequestContext,
  itemId: string,
  input: z.output<typeof shareCreateSchema>,
): Promise<NewsItemDto> {
  ctx.authorize('news.item.manage')
  const item = await loadItem(db, itemId)
  const teamIds = [...new Set(input.teamIds)]
  // Teams under row level security first: another organization's team is "not found".
  const teams = await db.select({ id: team.id }).from(team).where(inArray(team.id, teamIds))
  if (teams.length !== teamIds.length) throw notFound('team_not_found')
  for (const teamId of teamIds) ctx.authorize('news.item.manage', { teamId })

  const now = new Date()
  await db
    .insert(newsShare)
    .values(
      teamIds.map((teamId) => ({
        organizationId: ctx.organization.id,
        itemId,
        teamId,
        note: input.note,
        sharedBy: ctx.user.id,
        sharedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [newsShare.itemId, newsShare.teamId],
      set: { note: input.note, sharedBy: ctx.user.id, sharedAt: now },
    })
  if (item.status !== 'curated') {
    await db
      .update(newsItem)
      .set({ status: 'curated', curatedBy: ctx.user.id, curatedAt: now })
      .where(eq(newsItem.id, itemId))
  }
  return getItem(db, ctx, itemId)
}

/** Takes a forwarded item back from a team. */
export async function removeShare(db: Tx, ctx: RequestContext, shareId: string): Promise<void> {
  ctx.authorize('news.item.manage')
  const [row] = await db
    .select({ id: newsShare.id, teamId: newsShare.teamId })
    .from(newsShare)
    .where(eq(newsShare.id, shareId))
  if (!row) throw notFound('news_share_not_found')
  ctx.authorize('news.item.manage', { teamId: row.teamId })
  await db.delete(newsShare).where(eq(newsShare.id, shareId))
}

/**
 * What the advisory team forwarded: to one team (team tab) or to all teams
 * the person may see (founders: their own). Newest first.
 */
export async function listSharedNews(
  db: Tx,
  ctx: RequestContext,
  options: { teamId?: string; limit: number },
): Promise<SharedNewsDto[]> {
  const scope = ctx.teamScope('news.share.read')
  if (options.teamId) await requireTeamAccess(db, ctx, options.teamId, 'news.share.read')
  const rows = await db
    .select({
      share: newsShare,
      item: {
        title: newsItem.title,
        url: newsItem.url,
        summary: newsItem.summary,
        excerpt: newsItem.excerpt,
        deadline: newsItem.deadline,
      },
      teamName: team.name,
      sharedByName: user.name,
    })
    .from(newsShare)
    .innerJoin(newsItem, eq(newsItem.id, newsShare.itemId))
    .innerJoin(team, eq(team.id, newsShare.teamId))
    .leftJoin(user, eq(user.id, newsShare.sharedBy))
    .where(
      and(
        teamCondition(scope, newsShare.teamId),
        options.teamId ? eq(newsShare.teamId, options.teamId) : undefined,
      ),
    )
    .orderBy(desc(newsShare.sharedAt), desc(newsShare.id))
    .limit(options.limit)
  return rows.map(({ share, item, teamName, sharedByName }) => ({
    id: share.id,
    itemId: share.itemId,
    teamId: share.teamId,
    teamName,
    title: item.title,
    url: item.url,
    // Without a summary the team reads the teaser of the source.
    summary: item.summary || item.excerpt,
    deadline: item.deadline,
    note: share.note,
    sharedAt: share.sharedAt.toISOString(),
    sharedByName,
  }))
}

/** Deadlines of forwarded items for the calendar (founders) – one entry per team. */
export async function listSharedDeadlines(
  db: Tx,
  ctx: RequestContext,
  range: { from: string; to: string; teamId?: string },
): Promise<
  Array<{
    shareId: string
    itemId: string
    teamId: string
    teamName: string
    title: string
    deadline: string
  }>
> {
  const scope = ctx.teamScope('news.share.read')
  const rows = await db
    .select({
      shareId: newsShare.id,
      itemId: newsItem.id,
      teamId: newsShare.teamId,
      teamName: team.name,
      title: newsItem.title,
      deadline: newsItem.deadline,
    })
    .from(newsShare)
    .innerJoin(newsItem, eq(newsItem.id, newsShare.itemId))
    .innerJoin(team, eq(team.id, newsShare.teamId))
    .where(
      and(
        teamCondition(scope, newsShare.teamId),
        range.teamId ? eq(newsShare.teamId, range.teamId) : undefined,
        sql`${newsItem.deadline} between ${range.from} and ${range.to}`,
      ),
    )
    .orderBy(newsItem.deadline, newsShare.id)
  return rows.flatMap((row) => (row.deadline ? [{ ...row, deadline: row.deadline }] : []))
}
