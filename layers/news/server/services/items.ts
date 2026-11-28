import type { SQL } from 'drizzle-orm'
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { z } from 'zod'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import type {
  ItemListQuery,
  NewsItemDto,
  NewsItemPageDto,
  NewsItemStatus,
  NewsShareDto,
  itemCreateSchema,
  itemUpdateSchema,
} from '../../shared/schemas'
import { NEWS_ITEM_STATUSES, NEWS_PAGE_SIZE } from '../../shared/schemas'
import { newsItem, newsShare, newsSource } from '../db/schema'

type ItemRow = typeof newsItem.$inferSelect

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)

/** Loads an item under row level security (another organization's: 404). */
export async function loadItem(db: Tx, itemId: string): Promise<ItemRow> {
  const [row] = await db.select().from(newsItem).where(eq(newsItem.id, itemId))
  if (!row) throw notFound('news_item_not_found')
  return row
}

const curator = alias(user, 'curator')
const sharer = alias(user, 'sharer')

/** Shares of the given items with team and person names (one query, no N+1). */
async function sharesOf(db: Tx, itemIds: string[]): Promise<Map<string, NewsShareDto[]>> {
  const byItem = new Map<string, NewsShareDto[]>()
  if (!itemIds.length) return byItem
  const rows = await db
    .select({
      share: newsShare,
      teamName: team.name,
      sharedByName: sharer.name,
    })
    .from(newsShare)
    .innerJoin(team, eq(team.id, newsShare.teamId))
    .leftJoin(sharer, eq(sharer.id, newsShare.sharedBy))
    .where(inArray(newsShare.itemId, itemIds))
    .orderBy(asc(team.name), asc(newsShare.id))
  for (const { share, teamName, sharedByName } of rows) {
    const list = byItem.get(share.itemId) ?? []
    list.push({
      id: share.id,
      teamId: share.teamId,
      teamName,
      note: share.note,
      sharedAt: share.sharedAt.toISOString(),
      sharedByName,
    })
    byItem.set(share.itemId, list)
  }
  return byItem
}

async function toDtos(
  db: Tx,
  rows: Array<{ item: ItemRow; sourceName: string | null; curatedByName: string | null }>,
): Promise<NewsItemDto[]> {
  const shares = await sharesOf(
    db,
    rows.map((row) => row.item.id),
  )
  return rows.map(({ item, sourceName, curatedByName }) => ({
    id: item.id,
    sourceId: item.sourceId,
    sourceName,
    title: item.title,
    url: item.url,
    excerpt: item.excerpt,
    summary: item.summary,
    summarizedAt: item.summarizedAt?.toISOString() ?? null,
    publishedAt: item.publishedAt?.toISOString() ?? null,
    deadline: item.deadline,
    status: item.status,
    curatedByName,
    curatedAt: item.curatedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    shares: shares.get(item.id) ?? [],
  }))
}

function selectItems(db: Tx) {
  return db
    .select({ item: newsItem, sourceName: newsSource.name, curatedByName: curator.name })
    .from(newsItem)
    .leftJoin(newsSource, eq(newsSource.id, newsItem.sourceId))
    .leftJoin(curator, eq(curator.id, newsItem.curatedBy))
}

export async function getItem(db: Tx, ctx: RequestContext, itemId: string): Promise<NewsItemDto> {
  ctx.authorize('news.item.read')
  const rows = await selectItems(db).where(eq(newsItem.id, itemId))
  if (!rows[0]) throw notFound('news_item_not_found')
  return (await toDtos(db, rows))[0]!
}

/**
 * The inbox of the advisory team: one status at a time, searchable, newest
 * first (by publication, else by arrival); counts per status for the tabs.
 */
export async function listItems(
  db: Tx,
  ctx: RequestContext,
  query: ItemListQuery,
): Promise<NewsItemPageDto> {
  ctx.authorize('news.item.read')
  const search = query.q ? `%${escapeLike(query.q)}%` : undefined
  const filter: SQL | undefined = and(
    search
      ? or(
          ilike(newsItem.title, search),
          ilike(newsItem.summary, search),
          ilike(newsItem.excerpt, search),
        )
      : undefined,
    query.sourceId ? eq(newsItem.sourceId, query.sourceId) : undefined,
  )
  const where = and(filter, eq(newsItem.status, query.status))

  const countRows = await db
    .select({ status: newsItem.status, n: count() })
    .from(newsItem)
    .where(filter)
    .groupBy(newsItem.status)
  const counts = Object.fromEntries(
    NEWS_ITEM_STATUSES.map((status) => [
      status,
      countRows.find((row) => row.status === status)?.n ?? 0,
    ]),
  ) as Record<NewsItemStatus, number>

  // Curated items: the next deadline first – that is what the advisory team works on.
  const order =
    query.status === 'curated'
      ? [sql`${newsItem.deadline} asc nulls last`, desc(newsItem.curatedAt), desc(newsItem.id)]
      : [
          sql`coalesce(${newsItem.publishedAt}, ${newsItem.createdAt}) desc`,
          desc(newsItem.createdAt),
          desc(newsItem.id),
        ]
  const rows = await selectItems(db)
    .where(where)
    .orderBy(...order)
    .limit(NEWS_PAGE_SIZE)
    .offset((query.page - 1) * NEWS_PAGE_SIZE)

  return {
    items: await toDtos(db, rows),
    total: counts[query.status],
    page: query.page,
    pageSize: NEWS_PAGE_SIZE,
    counts,
  }
}

/** An item entered by hand (no source delivers it); curated right away. */
export async function createItem(
  db: Tx,
  ctx: RequestContext,
  input: z.output<typeof itemCreateSchema>,
): Promise<NewsItemDto> {
  ctx.authorize('news.item.manage')
  const [existing] = await db
    .select({ id: newsItem.id })
    .from(newsItem)
    .where(eq(newsItem.url, input.url))
  if (existing) throw conflict('news_item_exists', { id: existing.id })
  const now = new Date()
  const [row] = await db
    .insert(newsItem)
    .values({
      organizationId: ctx.organization.id,
      title: input.title,
      url: input.url,
      summary: input.summary,
      summarizedAt: input.summary ? now : null,
      deadline: input.deadline,
      status: 'curated',
      curatedBy: ctx.user.id,
      curatedAt: now,
      createdBy: ctx.user.id,
    })
    .returning()
  return getItem(db, ctx, row!.id)
}

/** Curating: take over or dismiss, correct title, summary and deadline. */
export async function updateItem(
  db: Tx,
  ctx: RequestContext,
  itemId: string,
  input: z.output<typeof itemUpdateSchema>,
): Promise<NewsItemDto> {
  ctx.authorize('news.item.manage')
  const current = await loadItem(db, itemId)
  const curated = input.status === 'curated' && current.status !== 'curated'
  await db
    .update(newsItem)
    .set({
      ...input,
      ...(input.summary !== undefined && input.summary !== current.summary
        ? { summarizedAt: new Date() }
        : {}),
      ...(curated ? { curatedBy: ctx.user.id, curatedAt: new Date() } : {}),
    })
    .where(eq(newsItem.id, itemId))
  return getItem(db, ctx, itemId)
}

/** Removes an item with its shares (e.g. one entered by mistake). */
export async function deleteItem(db: Tx, ctx: RequestContext, itemId: string): Promise<void> {
  ctx.authorize('news.item.manage')
  await loadItem(db, itemId)
  await db.delete(newsItem).where(eq(newsItem.id, itemId))
}
