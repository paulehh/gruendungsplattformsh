import { eq, inArray, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { aiConversation } from '../../../assistant/server/db/schema'
import { createMockProvider } from '../../../assistant/server/providers/mock'
import { chat } from '../../../assistant/server/services/chat'
import {
  clearAiSearchSources,
  registerAiSearchSource,
} from '../../../assistant/server/services/search-sources'
import { withTenant } from '../../../core/server/db/client'
import { organization, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { addDays, todayKey } from '../../../core/shared/time'
import { newsItem, newsShare } from '../../server/db/schema'
import { newsAiSearchSource, searchNewsForQuestion } from '../../server/services/ai-search'

/**
 * Funding calls as a source of the chat assistant: who finds which item. The
 * test creates its own items with a made-up word and removes them afterwards.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({
  ...process.env,
  AI_DEFAULT_PROVIDER: 'mock',
  AI_DEFAULT_EMBEDDING_PROVIDER: 'none',
  AI_MOCK_STREAM_DELAY_MS: '0',
})

const word = `Quantenkompost${Date.now().toString(36)}`
const question = `Gibt es eine Förderung für ${word}?`
const today = todayKey()

let advisor: RequestContext
let founder: RequestContext
let otherFounder: RequestContext
let foreignAdvisor: RequestContext
const ids: Record<string, string> = {}

async function contextOf(email: string): Promise<RequestContext> {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error(`no membership: ${email}`)
  return ctx
}

const search = (ctx: RequestContext, options: { today?: string } = {}) =>
  withTenant(app.db, ctx.scope, (tx) =>
    searchNewsForQuestion(tx, ctx, { question, limit: 10, ...options }),
  )

beforeAll(async () => {
  advisor = await contextOf('beratung@nordstadt.example')
  founder = await contextOf('team@nordstadt.example')
  otherFounder = await contextOf('team2@nordstadt.example')
  foreignAdvisor = await contextOf('beratung@suedhafen.example')
  const [nord] = await owner.db
    .select()
    .from(organization)
    .where(eq(organization.slug, 'nordstadt'))
  const [sued] = await owner.db
    .select()
    .from(organization)
    .where(eq(organization.slug, 'suedhafen'))

  const item = (key: string, values: Partial<typeof newsItem.$inferInsert>) => ({
    organizationId: nord!.id,
    title: `${key} ${word}`,
    url: `https://foerderung.example/${word}/${key}`,
    summary: `Zuschuss für Vorhaben rund um ${word}.`,
    status: 'curated' as const,
    deadline: addDays(today, 30),
    ...values,
  })
  const rows = await owner.db
    .insert(newsItem)
    .values([
      item('Fonds', {}),
      item('Abgelaufen', { deadline: addDays(today, -1) }),
      item('Neu', { status: 'new' }),
      item('Verworfen', { status: 'dismissed' }),
      item('Weitergeleitet', { deadline: null }),
      item('Hafen', { organizationId: sued!.id }),
    ])
    .returning({ id: newsItem.id, title: newsItem.title })
  for (const row of rows) ids[row.title.split(' ')[0]!] = row.id
  await owner.db.insert(newsShare).values({
    organizationId: nord!.id,
    itemId: ids.Weitergeleitet!,
    teamId: founder.teams[0]!.id,
  })
})

afterAll(async () => {
  await owner.db.delete(newsItem).where(inArray(newsItem.id, Object.values(ids)))
  await owner.db.delete(aiConversation).where(like(aiConversation.title, `%${word}%`))
  clearAiSearchSources()
  await app.close()
  await owner.close()
})

describe('funding calls for the chat assistant', () => {
  it('the advisory team finds curated calls whose deadline has not passed', async () => {
    const hits = await search(advisor)
    expect(hits.map((hit) => hit.ref.id).sort()).toEqual([ids.Fonds, ids.Weitergeleitet].sort())
    const fonds = hits.find((hit) => hit.ref.id === ids.Fonds)!
    expect(fonds).toMatchObject({
      ref: { type: 'news_item' },
      title: `Förderhinweis: Fonds ${word}`,
      href: `https://foerderung.example/${word}/Fonds`,
    })
    const day = addDays(today, 30)
    expect(fonds.text).toContain(`Frist: ${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`)
    expect(hits.find((hit) => hit.ref.id === ids.Weitergeleitet)!.text).toContain(
      'Frist: keine angegeben',
    )
  })

  it('drops calls once their deadline has passed', async () => {
    const hits = await search(advisor, { today: addDays(today, 31) })
    expect(hits.map((hit) => hit.ref.id)).toEqual([ids.Weitergeleitet])
  })

  it('founders find only the calls forwarded to their own team', async () => {
    expect((await search(founder)).map((hit) => hit.ref.id)).toEqual([ids.Weitergeleitet])
    expect(await search(otherFounder)).toEqual([])
  })

  it('never crosses organizations', async () => {
    expect((await search(foreignAdvisor)).map((hit) => hit.ref.id)).toEqual([ids.Hafen])
  })

  it('the chat cites the calls and links them to their page', async () => {
    clearAiSearchSources()
    registerAiSearchSource(newsAiSearchSource)
    const result = await chat(
      app.db,
      advisor,
      env,
      { conversationId: null, teamId: null, message: question },
      { provider: createMockProvider({ delayMs: 0 }) },
    )
    expect(result.assistant.sources).toEqual(
      expect.arrayContaining([
        {
          key: `news_item:${ids.Fonds}`,
          title: `Förderhinweis: Fonds ${word}`,
          href: `https://foerderung.example/${word}/Fonds`,
          external: true,
        },
      ]),
    )
  })
})
