import { sql } from 'drizzle-orm'
import { boolean, date, index, pgEnum, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
// Relative imports: this file is also loaded by drizzle-kit and tsx scripts,
// which do not know the `#layers` alias.
import {
  createdAt,
  id,
  tenantIsolation,
  timestamptz,
  updatedAt,
} from '../../../core/server/db/helpers'
import { organization, team, user } from '../../../core/server/db/schema'

const organizationRef = () =>
  uuid('organization_id')
    .notNull()
    .references(() => organization.id, { onDelete: 'cascade' })
const userRef = (name: string) => uuid(name).references(() => user.id, { onDelete: 'set null' })

export const newsSourceKind = pgEnum('news_source_kind', ['rss', 'web'])
export const newsItemStatus = pgEnum('news_item_status', ['new', 'curated', 'dismissed'])

/**
 * Where news come from: a RSS/Atom feed or a web page without a feed. Fetched
 * by the server only (ADR 0019); the browser never contacts a source.
 */
export const newsSource = pgTable(
  'news_source',
  {
    id: id(),
    organizationId: organizationRef(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    kind: newsSourceKind('kind').notNull().default('rss'),
    /** Web pages: only links whose address contains this text become news. */
    linkFilter: text('link_filter').notNull().default(''),
    active: boolean('active').notNull().default(true),
    /** Person in whose name new items are summarized (runAi acts for a person). */
    createdBy: userRef('created_by'),
    /** Conditional requests: values of the last successful response. */
    etag: text('etag'),
    lastModified: text('last_modified'),
    /** Web pages: links seen on the page so far (the first fetch only records them). */
    knownLinks: text('known_links')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    lastFetchedAt: timestamptz('last_fetched_at'),
    /** `ok` or the error code of the last fetch, e.g. `news_fetch_timeout`. */
    lastStatus: text('last_status'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('news_source_url_unique').on(t.organizationId, t.url),
    tenantIsolation('news_source', t.organizationId),
  ],
)

/**
 * One piece of news: a funding programme, a competition, a call. Only title,
 * link, a short excerpt and the summary are stored – never the full text.
 */
export const newsItem = pgTable(
  'news_item',
  {
    id: id(),
    organizationId: organizationRef(),
    /** `null` for items entered by hand or whose source was removed. */
    sourceId: uuid('source_id').references(() => newsSource.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    /** Teaser of the feed or page, plain text, at most 500 characters. */
    excerpt: text('excerpt').notNull().default(''),
    /** Written by the assistant or the advisory team; shown with the link. */
    summary: text('summary').notNull().default(''),
    summarizedAt: timestamptz('summarized_at'),
    publishedAt: timestamptz('published_at'),
    /** Suggested by a rule when fetched, confirmed or changed when curated. */
    deadline: date('deadline'),
    status: newsItemStatus('status').notNull().default('new'),
    curatedBy: userRef('curated_by'),
    curatedAt: timestamptz('curated_at'),
    createdBy: userRef('created_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('news_item_url_unique').on(t.organizationId, t.url),
    index('news_item_status_idx').on(t.organizationId, t.status, t.createdAt),
    tenantIsolation('news_item', t.organizationId),
  ],
)

/** An item forwarded to a founding team, with a note of the advisory team. */
export const newsShare = pgTable(
  'news_share',
  {
    id: id(),
    organizationId: organizationRef(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => newsItem.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id')
      .notNull()
      .references(() => team.id, { onDelete: 'cascade' }),
    note: text('note').notNull().default(''),
    sharedBy: userRef('shared_by'),
    sharedAt: timestamptz('shared_at').notNull().defaultNow(),
  },
  (t) => [
    unique('news_share_unique').on(t.itemId, t.teamId),
    index('news_share_team_idx').on(t.teamId, t.sharedAt),
    tenantIsolation('news_share', t.organizationId),
  ],
)
