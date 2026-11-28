// DRAFT – not migrated. drizzle-kit only picks up `schema.ts`; rename this file
// when the module is built (see README.md). Relative imports on purpose.
import { boolean, date, index, pgEnum, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { createdAt, id, tenantIsolation, timestamptz } from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const teamRef = () =>
  uuid('team_id')
    .notNull()
    .references(() => team.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const newsSourceKind = pgEnum('news_source_kind', ['rss', 'web'])
export const newsItemStatus = pgEnum('news_item_status', ['new', 'curated', 'dismissed'])

export const newsSource = pgTable(
  'news_source',
  {
    id: id(),
    organizationId: organizationRef(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    kind: newsSourceKind('kind').notNull().default('rss'),
    active: boolean('active').notNull().default(true),
    lastFetchedAt: timestamptz('last_fetched_at'),
    createdAt: createdAt(),
  },
  (t) => [tenantIsolation('news_source', t.organizationId)],
)

export const newsItem = pgTable(
  'news_item',
  {
    id: id(),
    organizationId: organizationRef(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => newsSource.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    /** Summary written by the assistant; the link to the source is always shown with it. */
    summary: text('summary').notNull().default(''),
    publishedAt: timestamptz('published_at'),
    deadline: date('deadline'),
    status: newsItemStatus('status').notNull().default('new'),
    curatedBy: userRef('curated_by'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('news_item_url_unique').on(t.organizationId, t.url),
    index('news_item_status_idx').on(t.organizationId, t.status),
    tenantIsolation('news_item', t.organizationId),
  ],
)

/** An item forwarded to a founding team. */
export const newsShare = pgTable(
  'news_share',
  {
    id: id(),
    organizationId: organizationRef(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => newsItem.id, { onDelete: 'cascade' }),
    teamId: teamRef(),
    note: text('note').notNull().default(''),
    sharedBy: userRef('shared_by'),
    sharedAt: timestamptz('shared_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('news_share_unique').on(t.itemId, t.teamId),
    tenantIsolation('news_share', t.organizationId),
  ],
)
