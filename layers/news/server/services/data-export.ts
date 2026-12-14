import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { newsItem, newsShare, newsSource } from '../db/schema'

/**
 * News in the subject access and the team package (ADR 0021): sources and
 * items a person entered or curated, items they forwarded; for a team the
 * funding hints it received. Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })
type Texts = ReturnType<typeof messages>['news']

const shareColumns = (text: Texts['export'], withTeam: boolean): ExportTable['columns'] => {
  const t = text.shares
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'title', label: t.itemTitle },
    { key: 'url', label: t.url },
    { key: 'summary', label: t.summary },
    { key: 'deadline', label: t.deadline, type: 'date' as const },
    { key: 'note', label: t.note },
    { key: 'sharedBy', label: t.sharedBy },
    { key: 'sharedAt', label: t.sharedAt, type: 'datetime' as const },
  ]
}

async function shares(db: Tx, where: ReturnType<typeof eq>) {
  const sharer = alias(user, 'sharer')
  const rows = await db
    .select({ share: newsShare, item: newsItem, teamName: team.name, sharedBy: sharer.name })
    .from(newsShare)
    .innerJoin(newsItem, eq(newsItem.id, newsShare.itemId))
    .innerJoin(team, eq(team.id, newsShare.teamId))
    .leftJoin(sharer, eq(sharer.id, newsShare.sharedBy))
    .where(where)
    .orderBy(asc(newsShare.sharedAt), asc(newsShare.id))
  return rows.map(({ share, item, teamName, sharedBy }) => ({
    team: teamName,
    title: item.title,
    url: item.url,
    summary: item.summary,
    deadline: item.deadline,
    note: share.note,
    sharedBy,
    sharedAt: share.sharedAt.toISOString(),
  }))
}

export const newsExportSource: ExportSource = {
  id: 'news',
  moduleId: 'news',
  auditLabels: { de: de.audit.actions, en: en.audit.actions },
  subjectColumns: [
    'news_source.created_by',
    'news_item.curated_by',
    'news_item.created_by',
    'news_share.shared_by',
  ],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const sources = await db
      .select()
      .from(newsSource)
      .where(eq(newsSource.createdBy, subject.userId))
      .orderBy(asc(newsSource.createdAt), asc(newsSource.id))
    const items = await db
      .select()
      .from(newsItem)
      .where(or(eq(newsItem.createdBy, subject.userId), eq(newsItem.curatedBy, subject.userId)))
      .orderBy(asc(newsItem.createdAt), asc(newsItem.id))
    const n = messages(ctx.locale).news
    const text = n.export
    const s = text.sources
    const i = text.items
    return {
      tables: [
        {
          id: 'news.sources',
          title: s.title,
          columns: [
            { key: 'name', label: s.name },
            { key: 'url', label: s.url },
            { key: 'kind', label: s.kind },
            { key: 'createdAt', label: s.createdAt, type: 'datetime' },
          ],
          rows: sources.map((row) => ({
            name: row.name,
            url: row.url,
            kind: n.sources.kinds[row.kind],
            createdAt: row.createdAt.toISOString(),
          })),
        },
        {
          id: 'news.items',
          title: i.title,
          columns: [
            { key: 'title', label: i.itemTitle },
            { key: 'url', label: i.url },
            { key: 'status', label: i.status },
            { key: 'deadline', label: i.deadline, type: 'date' },
            { key: 'relation', label: i.relation },
            { key: 'createdAt', label: i.createdAt, type: 'datetime' },
          ],
          rows: items.map((row) => {
            const created = row.createdBy === subject.userId
            const curated = row.curatedBy === subject.userId
            return {
              title: row.title,
              url: row.url,
              status: i.statuses[row.status],
              deadline: row.deadline,
              relation:
                created && curated
                  ? i.relations.both
                  : created
                    ? i.relations.creator
                    : i.relations.curator,
              createdAt: row.createdAt.toISOString(),
            }
          }),
        },
        {
          id: 'news.shares',
          title: text.shares.titleShared,
          columns: shareColumns(text, true).filter((column) => column.key !== 'sharedBy'),
          rows: await shares(db, eq(newsShare.sharedBy, subject.userId)),
        },
      ],
    }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('news.share.read', { teamId })) return { tables: [] }
    const text = messages(ctx.locale).news.export
    return {
      tables: [
        {
          id: 'news.shares',
          title: text.shares.title,
          columns: shareColumns(text, false),
          rows: await shares(db, eq(newsShare.teamId, teamId)),
        },
      ],
    }
  },
}
