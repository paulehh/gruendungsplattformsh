import type { AddressInfo } from 'node:net'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer } from 'node:http'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { aiAuditLog } from '../../../assistant/server/db/schema'
import { createMockProvider } from '../../../assistant/server/providers/mock'
import { withTenant } from '../../../core/server/db/client'
import { auditLog, organization, team, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { addDays, todayKey } from '../../../core/shared/time'
import { ForbiddenError } from '../../../core/shared/policy'
import { newsItem, newsShare, newsSource } from '../../server/db/schema'
import { runNewsFetch } from '../../server/services/fetch-run'
import type { Fetcher } from '../../server/services/fetcher'
import { createFetcher } from '../../server/services/fetcher'
import { newsCalendarSource } from '../../server/services/integrations'
import { getItem, listItems, updateItem } from '../../server/services/items'
import { listSharedNews, removeShare, shareItem } from '../../server/services/shares'
import { createSource, deleteSource, updateSource } from '../../server/services/sources'
import { summarizeItem } from '../../server/services/summary'

/**
 * News (H9) against a real PostgreSQL and a local HTTP server standing in for
 * the sources: rights and tenant isolation, curation and forwarding, the
 * fetch run with summaries, and the guards of the fetcher (ADR 0019).
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock', AI_MOCK_STREAM_DELAY_MS: '0' })
const today = todayKey()
const deadline = addDays(today, 50)
const deadlineText = `${deadline.slice(8, 10)}.${deadline.slice(5, 7)}.${deadline.slice(0, 4)}`

let teams: Record<string, string>
let orgId: string
let advisor: RequestContext
let founder: RequestContext
let founder2: RequestContext
let foreignAdvisor: RequestContext

async function contextOf(email: string): Promise<RequestContext> {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error(`no membership: ${email}`)
  return ctx
}

const asAdvisor = <T>(fn: (tx: Parameters<Parameters<typeof withTenant>[2]>[0]) => Promise<T>) =>
  withTenant(app.db, advisor.scope, fn)

// --- local stand-in for the sources -------------------------------------------
let base = ''
let pageVersion = 1
const requests: string[] = []
const FEED_ETAG = '"feed-v1"'

function feed(): string {
  const published = new Date(Date.now() - 86_400_000).toUTCString()
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Testquelle</title>
  <item><title>Gründungswettbewerb Nordstadt 2027</title><link>${base}/artikel/1</link>
    <description>Preisgelder für Teams aus Hochschulen. Einreichungsfrist: ${deadlineText}.</description>
    <pubDate>${published}</pubDate></item>
  <item><title>Zuschuss für Prototypen</title><link>${base}/artikel/2?utm_source=rss</link>
    <description><![CDATA[<p>Bis zu <b>15.000 Euro</b> für den ersten Prototyp.</p>]]></description>
    <pubDate>${published}</pubDate></item>
  <item><title>Alte Meldung</title><link>${base}/artikel/alt</link>
    <pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate></item>
</channel></rss>`
}

function listPage(): string {
  const extra =
    pageVersion > 1 ? '<li><a href="/wettbewerb/neu">Neuer Wettbewerb für Start-ups</a></li>' : ''
  return `<html><body><nav><a href="/impressum">Impressum der Testseite</a></nav><main><ul>
    <li><a href="/wettbewerb/a">Wettbewerb A für Gründungsteams</a></li>
    <li><a href="/wettbewerb/b">Wettbewerb B für Gründungsteams</a></li>${extra}
  </ul></main></body></html>`
}

function handle(request: IncomingMessage, response: ServerResponse) {
  const path = request.url ?? '/'
  requests.push(path)
  if (path === '/feed.xml') {
    if (request.headers['if-none-match'] === FEED_ETAG) {
      response.writeHead(304).end()
      return
    }
    response.writeHead(200, { 'content-type': 'application/rss+xml', etag: FEED_ETAG })
    response.end(feed())
  } else if (path.startsWith('/artikel/')) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(
      '<html><body><nav>Menü</nav><main><h1>Wettbewerb</h1><p>Teilnehmen können Teams aus allen Hochschulen des Landes. Das Preisgeld beträgt 10.000 Euro.</p></main></body></html>',
    )
  } else if (path === '/liste') {
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end(listPage())
  } else if (path === '/gross') {
    response.writeHead(200, { 'content-type': 'text/plain' })
    response.end('x'.repeat(4096))
  } else if (path === '/bild') {
    response.writeHead(200, { 'content-type': 'image/png' })
    response.end('png')
  } else if (path === '/schleife') {
    response.writeHead(302, { location: '/schleife' }).end()
  } else if (path === '/nach-innen') {
    response.writeHead(302, { location: `http://localhost:${new URL(base).port}/feed.xml` }).end()
  } else if (path === '/langsam') {
    // Never answers.
  } else {
    response.writeHead(404).end()
  }
}
const server = createServer(handle)

/** Fetcher for the local server: 127.0.0.1 is allowed like an intranet host. */
const fetcher: Fetcher = createFetcher({ enabled: true, privateHosts: ['127.0.0.1'] })

const createdSources: string[] = []
const createdShares: string[] = []

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  orgId = org!.id
  const rows = await owner.db.select().from(team).where(eq(team.organizationId, orgId))
  teams = Object.fromEntries(rows.map((row) => [row.name, row.id]))
  advisor = await contextOf('beratung@nordstadt.example')
  founder = await contextOf('team@nordstadt.example')
  founder2 = await contextOf('team2@nordstadt.example')
  foreignAdvisor = await contextOf('beratung@suedhafen.example')
})

afterAll(async () => {
  if (createdShares.length)
    await owner.db.delete(newsShare).where(inArray(newsShare.id, createdShares))
  if (createdSources.length) {
    await owner.db.delete(newsItem).where(inArray(newsItem.sourceId, createdSources))
    await owner.db.delete(newsSource).where(inArray(newsSource.id, createdSources))
  }
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await app.close()
  await owner.close()
})

async function seededItem(title: string) {
  const [row] = await owner.db
    .select()
    .from(newsItem)
    .where(and(eq(newsItem.organizationId, orgId), eq(newsItem.title, title)))
  return row!
}

describe('rights and tenant isolation', () => {
  it('shows the inbox to the advisory team only', async () => {
    const page = await asAdvisor((tx) => listItems(tx, advisor, { status: 'new', page: 1 }))
    expect(page.items.map((item) => item.title)).toEqual(
      expect.arrayContaining([
        'Innovationsgutschein für Gründungsteams aus Hochschulen',
        'Ideenwettbewerb Klima und Energie',
      ]),
    )
    expect(page.counts.curated).toBeGreaterThanOrEqual(2)
    expect(page.items.every((item) => item.status === 'new')).toBe(true)

    await expect(
      withTenant(app.db, founder.scope, (tx) => listItems(tx, founder, { status: 'new', page: 1 })),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('shows founders only what was forwarded to their own team', async () => {
    const solar = await withTenant(app.db, founder.scope, (tx) =>
      listSharedNews(tx, founder, { limit: 50 }),
    )
    expect(solar.map((item) => item.title)).toEqual([
      'Gründungsstipendium für Teams aus der Wissenschaft: neue Antragsrunde',
    ])
    expect(solar[0]!.note).toContain('nächsten Termin')

    const medi = await withTenant(app.db, founder2.scope, (tx) =>
      listSharedNews(tx, founder2, { limit: 50 }),
    )
    expect(medi).toEqual([])
    await expect(
      withTenant(app.db, founder2.scope, (tx) =>
        listSharedNews(tx, founder2, { teamId: teams.SolarSense!, limit: 50 }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('hides other organizations: items and teams are not found', async () => {
    const item = await seededItem('Ideenwettbewerb Klima und Energie')
    await expect(
      withTenant(app.db, foreignAdvisor.scope, (tx) => getItem(tx, foreignAdvisor, item.id)),
    ).rejects.toMatchObject({ code: 'news_item_not_found', status: 404 })
    const [harbour] = await owner.db
      .select()
      .from(newsItem)
      .where(eq(newsItem.title, 'Innovationspreis Hafenwirtschaft'))
    await expect(
      withTenant(app.db, foreignAdvisor.scope, (tx) =>
        shareItem(tx, foreignAdvisor, harbour!.id, { teamIds: [teams.SolarSense!], note: '' }),
      ),
    ).rejects.toMatchObject({ code: 'team_not_found', status: 404 })
    const foreignShared = await withTenant(app.db, foreignAdvisor.scope, (tx) =>
      listSharedNews(tx, foreignAdvisor, { limit: 50 }),
    )
    expect(foreignShared.map((entry) => entry.title)).toEqual(['Innovationspreis Hafenwirtschaft'])
  })

  it('lets founders neither curate nor manage sources', async () => {
    const item = await seededItem('Ideenwettbewerb Klima und Energie')
    await expect(
      withTenant(app.db, founder.scope, (tx) =>
        shareItem(tx, founder, item.id, { teamIds: [teams.SolarSense!], note: '' }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      withTenant(app.db, founder.scope, (tx) =>
        createSource(tx, founder, {
          name: 'X',
          url: 'https://x.example/feed',
          kind: 'rss',
          linkFilter: '',
          active: true,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('curation and forwarding', () => {
  it('forwards an item, takes it over and updates the note when forwarded again', async () => {
    const item = await seededItem('Ideenwettbewerb Klima und Energie')
    try {
      const shared = await asAdvisor((tx) =>
        shareItem(tx, advisor, item.id, { teamIds: [teams.MediTrack!], note: 'Erster Hinweis' }),
      )
      createdShares.push(...shared.shares.map((share) => share.id))
      expect(shared.status).toBe('curated')
      expect(shared.curatedByName).toBe(advisor.user.name)
      expect(shared.shares).toMatchObject([{ teamName: 'MediTrack', note: 'Erster Hinweis' }])

      const again = await asAdvisor((tx) =>
        shareItem(tx, advisor, item.id, { teamIds: [teams.MediTrack!], note: 'Zweiter Hinweis' }),
      )
      expect(again.shares).toHaveLength(1)
      expect(again.shares[0]!.note).toBe('Zweiter Hinweis')

      const medi = await withTenant(app.db, founder2.scope, (tx) =>
        listSharedNews(tx, founder2, { limit: 10 }),
      )
      // Without a summary the team reads the teaser of the source.
      expect(medi[0]).toMatchObject({ title: item.title, note: 'Zweiter Hinweis' })
      expect(medi[0]!.summary).toContain('Geschäftsideen')

      await asAdvisor((tx) => removeShare(tx, advisor, again.shares[0]!.id))
      expect(
        await withTenant(app.db, founder2.scope, (tx) =>
          listSharedNews(tx, founder2, { limit: 10 }),
        ),
      ).toEqual([])
    } finally {
      await owner.db
        .update(newsItem)
        .set({ status: 'new', curatedBy: null, curatedAt: null })
        .where(eq(newsItem.id, item.id))
    }
  })

  it('records who took an item over', async () => {
    const item = await seededItem('Innovationsgutschein für Gründungsteams aus Hochschulen')
    try {
      const curated = await asAdvisor((tx) =>
        updateItem(tx, advisor, item.id, { status: 'curated', deadline: addDays(today, 10) }),
      )
      expect(curated).toMatchObject({ status: 'curated', curatedByName: advisor.user.name })
      expect(curated.deadline).toBe(addDays(today, 10))
    } finally {
      await owner.db
        .update(newsItem)
        .set({ status: 'new', curatedBy: null, curatedAt: null, deadline: item.deadline })
        .where(eq(newsItem.id, item.id))
    }
  })

  it('puts deadlines into the calendar: curated ones for advisors, forwarded ones for the team', async () => {
    const range = { from: today, to: addDays(today, 90) }
    const advisory = await asAdvisor((tx) => newsCalendarSource.list(tx, advisor, range))
    expect(advisory.map((entry) => entry.title)).toEqual(
      expect.arrayContaining([
        'Accelerator-Programm für digitale Gesundheit',
        'Gründungsstipendium für Teams aus der Wissenschaft: neue Antragsrunde',
      ]),
    )
    expect(advisory.every((entry) => entry.teamId === null)).toBe(true)

    const solar = await withTenant(app.db, founder.scope, (tx) =>
      newsCalendarSource.list(tx, founder, range),
    )
    expect(solar).toMatchObject([
      {
        title: 'Gründungsstipendium für Teams aus der Wissenschaft: neue Antragsrunde',
        teamId: teams.SolarSense,
        feedSummary: expect.stringContaining('(SolarSense)'),
      },
    ])
    expect(
      await withTenant(app.db, founder2.scope, (tx) =>
        newsCalendarSource.list(tx, founder2, range),
      ),
    ).toEqual([])
  })
})

describe('sources and the fetch run', () => {
  let rssId: string
  let webId: string

  it('creates sources with an audit entry and refuses duplicates', async () => {
    const rss = await asAdvisor((tx) =>
      createSource(tx, advisor, {
        name: 'Testfeed',
        url: `${base}/feed.xml`,
        kind: 'rss',
        linkFilter: '',
        active: true,
      }),
    )
    const web = await asAdvisor((tx) =>
      createSource(tx, advisor, {
        name: 'Testseite',
        url: `${base}/liste`,
        kind: 'web',
        linkFilter: '/wettbewerb/',
        active: true,
      }),
    )
    rssId = rss.id
    webId = web.id
    createdSources.push(rssId, webId)
    await expect(
      asAdvisor((tx) =>
        createSource(tx, advisor, {
          name: 'Doppelt',
          url: `${base}/feed.xml`,
          kind: 'rss',
          linkFilter: '',
          active: true,
        }),
      ),
    ).rejects.toMatchObject({ code: 'news_source_exists', status: 409 })

    const [audit] = await owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'news.source.created'), eq(auditLog.entityId, rssId)))
    expect(audit).toMatchObject({ actorId: advisor.user.id, meta: { kind: 'rss' } })
  })

  it('fetches feeds, takes new entries over with a suggested deadline and summarizes them', async () => {
    const result = await runNewsFetch({
      db: app.db,
      modules,
      env,
      organizationId: orgId,
      fetcher,
      today,
      sourceIds: [rssId, webId],
      provider: createMockProvider(),
    })
    // Two recent feed entries; the web page only records its links on the first fetch.
    expect(result).toMatchObject({ sources: 2, failed: 0, newItems: 2, summarized: 2 })

    const items = await owner.db
      .select()
      .from(newsItem)
      .where(eq(newsItem.sourceId, rssId))
      .orderBy(newsItem.title)
    expect(items.map((item) => item.url)).toEqual([`${base}/artikel/1`, `${base}/artikel/2`])
    const [contest, grant] = items
    expect(contest!.deadline).toBe(deadline)
    expect(contest!.excerpt).toContain('Preisgelder')
    // Summarized from the feed text and the linked page (which is not stored).
    expect(contest!.summary.length).toBeGreaterThan(0)
    expect(grant!.excerpt).toBe('Bis zu 15.000 Euro für den ersten Prototyp.')
    expect(requests).toContain('/artikel/1')

    const audits = await owner.db
      .select()
      .from(aiAuditLog)
      .where(eq(aiAuditLog.purpose, 'news_summary'))
      .orderBy(desc(aiAuditLog.createdAt))
      .limit(2)
    expect(audits).toHaveLength(2)
    expect(audits[0]).toMatchObject({ userId: advisor.user.id, dataClasses: ['knowledge'] })

    const [web] = await owner.db.select().from(newsSource).where(eq(newsSource.id, webId))
    expect(web!.knownLinks).toEqual([`${base}/wettbewerb/a`, `${base}/wettbewerb/b`])
    expect(web!.lastStatus).toBe('ok')
  })

  it('asks again conditionally and turns new links of a page into items', async () => {
    pageVersion = 2
    const result = await runNewsFetch({
      db: app.db,
      modules,
      env,
      organizationId: orgId,
      fetcher,
      today,
      sourceIds: [rssId, webId],
      provider: createMockProvider(),
    })
    // The feed answers 304 (ETag); the page has one new link.
    expect(result).toMatchObject({ newItems: 1, failed: 0 })
    const [link] = await owner.db.select().from(newsItem).where(eq(newsItem.sourceId, webId))
    expect(link).toMatchObject({
      title: 'Neuer Wettbewerb für Start-ups',
      url: `${base}/wettbewerb/neu`,
      status: 'new',
    })
  })

  it('records the error of a failing source and starts over after a change', async () => {
    await asAdvisor((tx) => updateSource(tx, advisor, webId, { url: `${base}/fehlt` }))
    const result = await runNewsFetch({
      db: app.db,
      modules,
      env,
      organizationId: orgId,
      fetcher,
      today,
      sourceIds: [webId],
      provider: createMockProvider(),
    })
    expect(result).toMatchObject({ sources: 1, failed: 1 })
    const [web] = await owner.db.select().from(newsSource).where(eq(newsSource.id, webId))
    expect(web).toMatchObject({ lastStatus: 'news_fetch_status', knownLinks: [] })
  })

  it('summarizes an item on request, for the advisory team only', async () => {
    const [item] = await owner.db.select().from(newsItem).where(eq(newsItem.sourceId, webId))
    const deps = { fetcher, today, provider: createMockProvider() }
    await expect(summarizeItem(app.db, founder, env, item!.id, deps)).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(summarizeItem(app.db, foreignAdvisor, env, item!.id, deps)).rejects.toMatchObject({
      code: 'news_item_not_found',
    })
    // The item's page does not exist any more and it has no excerpt: nothing to summarize.
    await expect(summarizeItem(app.db, advisor, env, item!.id, deps)).rejects.toMatchObject({
      code: 'news_summary_no_text',
    })

    const [contest] = await owner.db
      .select()
      .from(newsItem)
      .where(eq(newsItem.url, `${base}/artikel/1`))
    const summarized = await summarizeItem(app.db, advisor, env, contest!.id, deps)
    expect(summarized.summary).toContain('Preisgelder')
  })

  it('keeps curated items when a source is deleted', async () => {
    const [contest] = await owner.db
      .select()
      .from(newsItem)
      .where(eq(newsItem.url, `${base}/artikel/1`))
    await asAdvisor((tx) => updateItem(tx, advisor, contest!.id, { status: 'curated' }))
    await asAdvisor((tx) => deleteSource(tx, advisor, rssId))
    const left = await owner.db
      .select({ url: newsItem.url, sourceId: newsItem.sourceId })
      .from(newsItem)
      .where(inArray(newsItem.url, [`${base}/artikel/1`, `${base}/artikel/2`]))
    expect(left).toEqual([{ url: `${base}/artikel/1`, sourceId: null }])
    await owner.db.delete(newsItem).where(eq(newsItem.url, `${base}/artikel/1`))
  })
})

describe('fetcher guards (ADR 0019)', () => {
  const strict = createFetcher({ enabled: true, privateHosts: [] })

  it('allows only https and blocks internal addresses, also behind DNS names', async () => {
    await expect(strict(`${base}/feed.xml`, { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_invalid_url',
    })
    await expect(strict('https://127.0.0.1/', { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_blocked',
    })
    await expect(strict('https://[::1]/', { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_blocked',
    })
    await expect(strict('https://localhost/', { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_blocked',
    })
    await expect(strict('ftp://example.com/', { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_invalid_url',
    })
  })

  it('checks every redirect like the first request', async () => {
    await expect(fetcher(`${base}/nach-innen`, { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_invalid_url',
    })
    await expect(fetcher(`${base}/schleife`, { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_redirects',
    })
  })

  it('limits size, time and content type', async () => {
    const small = createFetcher({
      enabled: true,
      privateHosts: ['127.0.0.1'],
      maxBytes: 1024,
      timeoutMs: 300,
    })
    await expect(small(`${base}/gross`, { accept: 'html' })).rejects.toMatchObject({
      code: 'news_fetch_too_large',
    })
    await expect(small(`${base}/langsam`, { accept: 'html' })).rejects.toMatchObject({
      code: 'news_fetch_timeout',
    })
    await expect(fetcher(`${base}/bild`, { accept: 'html' })).rejects.toMatchObject({
      code: 'news_fetch_type',
    })
    const off = createFetcher({ enabled: false, privateHosts: ['127.0.0.1'] })
    await expect(off(`${base}/feed.xml`, { accept: 'feed' })).rejects.toMatchObject({
      code: 'news_fetch_disabled',
    })
  })
})
