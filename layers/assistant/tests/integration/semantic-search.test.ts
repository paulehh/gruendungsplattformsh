import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { organization, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext, buildContextForUser } from '../../../core/server/services/context'
import { knowledgeChunk } from '../../../knowledge/server/db/schema'
import { listArticles } from '../../../knowledge/server/services/articles'
import { embeddingCoverage } from '../../../knowledge/server/services/embeddings'
import { retrieveForQuestion } from '../../../knowledge/server/services/search'
import { articleListQuerySchema } from '../../../knowledge/shared/schemas'
import { aiAuditLog } from '../../server/db/schema'
import type { EmbeddingProvider } from '../../server/providers/embeddings'
import {
  clearQueryCache,
  embedQuery,
  resolveOrganizationEmbedder,
  runKnowledgeIndexing,
} from '../../server/services/embeddings'
import { getAiSettings, getAssistantStatus, updateAiSettings } from '../../server/services/settings'

/**
 * Semantic search against a real PostgreSQL with pgvector: indexing through
 * the gateway (audited, only with the release of the class `knowledge`),
 * hybrid retrieval that finds other wording, visibility and tenant isolation
 * in the vector channel, and model changes.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock', MISTRAL_API_KEY: 'test-key' })

/**
 * Test embedder with fixed "fields of meaning": words of the same field land
 * on the same axis, so "Moneten" is close to "Finanzierung" although no
 * word matches – deterministic stand-in for a real model.
 */
const FIELDS = [
  ['geld', 'moneten', 'finanz', 'förder', 'kapital', 'darlehen', 'investor'],
  ['kund', 'interview', 'nutzer', 'zielgruppe'],
  ['patent', 'erfindung', 'schutzrecht', 'marke'],
  ['vertrieb', 'absatz', 'hardware', 'handel'],
]
function fieldVector(text: string): number[] {
  const lower = text.toLowerCase()
  const vector = [
    ...FIELDS.map((words) => words.filter((word) => lower.includes(word)).length),
    0.2,
  ]
  const norm = Math.hypot(...vector)
  return vector.map((entry) => entry / norm)
}
function fieldEmbedder(
  options: { id?: 'local' | 'mistral'; model?: string; external?: boolean } = {},
): EmbeddingProvider & { calls: number } {
  const provider = {
    calls: 0,
    info: {
      id: options.id ?? 'local',
      model: options.model ?? 'fields-1',
      external: options.external ?? false,
      configured: true,
    },
    minSimilarity: 0.6,
    async embed(texts: string[]) {
      provider.calls++
      return { vectors: texts.map(fieldVector), inputTokens: texts.length }
    },
  }
  return provider
}

let northId: string
let southId: string
let advisor: RequestContext
let founder: RequestContext
let admin: RequestContext
let southAdvisor: RequestContext

async function contextOf(email: string): Promise<RequestContext> {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error(`no membership: ${email}`)
  return ctx
}
const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)
const auditOf = (purpose: string) =>
  owner.db
    .select()
    .from(aiAuditLog)
    .where(eq(aiAuditLog.purpose, purpose))
    .orderBy(desc(aiAuditLog.createdAt))
const chunksOf = (organizationId: string) =>
  owner.db.select().from(knowledgeChunk).where(eq(knowledgeChunk.organizationId, organizationId))

beforeAll(async () => {
  const orgs = await owner.db.select().from(organization)
  northId = orgs.find((org) => org.slug === 'nordstadt')!.id
  southId = orgs.find((org) => org.slug === 'suedhafen')!.id
  advisor = await contextOf('beratung@nordstadt.example')
  founder = await contextOf('team@nordstadt.example')
  admin = await contextOf('admin@nordstadt.example')
  southAdvisor = await contextOf('beratung@suedhafen.example')
  clearQueryCache()
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('indexing the knowledge base', () => {
  it('lets founders not index anything', async () => {
    const result = await runKnowledgeIndexing({
      db: app.db,
      ctx: founder,
      env,
      provider: fieldEmbedder(),
    })
    expect(result).toEqual({ model: null, embedded: 0, remaining: false })
  })

  it('embeds every chunk of the own organization through the audited gateway', async () => {
    const provider = fieldEmbedder()
    const chunks = await chunksOf(northId)
    const result = await runKnowledgeIndexing({
      db: app.db,
      ctx: advisor,
      env,
      provider,
      batchSize: 10,
    })
    expect(result).toEqual({ model: 'fields-1', embedded: chunks.length, remaining: false })
    expect(provider.calls).toBe(Math.ceil(chunks.length / 10))

    const coverage = await as(advisor, (tx) => embeddingCoverage(tx, advisor, 'fields-1'))
    expect(coverage).toEqual({ total: chunks.length, embedded: chunks.length })
    // The other organization is untouched.
    const south = await owner.db
      .select()
      .from(knowledgeChunk)
      .where(and(eq(knowledgeChunk.organizationId, southId), isNotNull(knowledgeChunk.embedding)))
    expect(south).toHaveLength(0)

    const audit = await auditOf('knowledge_index')
    expect(audit).toHaveLength(Math.ceil(chunks.length / 10))
    expect(audit[0]).toMatchObject({
      userId: advisor.user.id,
      providerId: 'local',
      model: 'fields-1',
      dataClasses: ['knowledge'],
      status: 'ok',
    })
    expect(
      audit.flatMap((row) => row.recordRefs).every((ref) => ref.type === 'knowledge_chunk'),
    ).toBe(true)

    // Nothing left: a second run calls no model.
    const again = await runKnowledgeIndexing({ db: app.db, ctx: advisor, env, provider })
    expect(again.embedded).toBe(0)
    expect(provider.calls).toBe(Math.ceil(chunks.length / 10))
  })

  it('stops after maxBatches and reports that chunks remain', async () => {
    const provider = fieldEmbedder({ model: 'fields-partial' })
    const result = await runKnowledgeIndexing({
      db: app.db,
      ctx: advisor,
      env,
      provider,
      batchSize: 2,
      maxBatches: 1,
    })
    expect(result).toEqual({ model: 'fields-partial', embedded: 2, remaining: true })
    // Back to the complete model for the following tests.
    await runKnowledgeIndexing({ db: app.db, ctx: advisor, env, provider: fieldEmbedder() })
  })

  it('acts for a person from a job via buildContextForUser', async () => {
    const ctx = await buildContextForUser(app.db, modules, advisor.user.id, northId)
    expect(ctx?.organization.id).toBe(northId)
    // No membership in the other organization: no context, the job does nothing.
    expect(await buildContextForUser(app.db, modules, advisor.user.id, southId)).toBeNull()
  })
})

describe('hybrid retrieval', () => {
  it('finds articles with other wording that the full-text search misses', async () => {
    const question = 'Moneten?'
    expect(await as(founder, (tx) => retrieveForQuestion(tx, founder, { question }))).toEqual([])

    const queryVector = await embedQuery(app.db, founder, env, question, fieldEmbedder())
    expect(queryVector).toMatchObject({ model: 'fields-1', minSimilarity: 0.6, external: false })
    const hits = await as(founder, (tx) =>
      retrieveForQuestion(tx, founder, { question, queryVector, limit: 5 }),
    )
    const finance = hits.find((hit) => hit.title === 'Finanzierungsformen im Überblick')
    expect(finance?.match).toBe('meaning')
    expect(hits.every((hit) => hit.match === 'meaning')).toBe(true)

    // The query is the person's own input: audited without a data class or records.
    const [audit] = await auditOf('search')
    expect(audit).toMatchObject({ userId: founder.user.id, dataClasses: [], recordRefs: [] })
  })

  it('embeds a repeated query only once (paging)', async () => {
    const provider = fieldEmbedder()
    await embedQuery(app.db, founder, env, 'Kapital für Hardware', provider)
    await embedQuery(app.db, founder, env, 'Kapital für Hardware', provider)
    expect(provider.calls).toBe(1)
  })

  it('keeps drafts and advisors-only articles out of the vector channel for founders', async () => {
    const draft = 'Vertriebskanäle für Hardware-Produkte'
    const query = articleListQuerySchema.parse({ q: 'Absatzwege', pageSize: 50 })
    const queryVector = await embedQuery(app.db, advisor, env, 'Absatzwege', fieldEmbedder())

    const forAdvisor = await as(advisor, (tx) => listArticles(tx, advisor, query, { queryVector }))
    expect(forAdvisor.semantic).toEqual({ external: false })
    expect(forAdvisor.items.find((item) => item.title === draft)?.match).toBe('meaning')
    // Without a vector the list finds nothing for this wording.
    expect((await as(advisor, (tx) => listArticles(tx, advisor, query))).total).toBe(0)

    const forFounder = await as(founder, (tx) => listArticles(tx, founder, query, { queryVector }))
    expect(forFounder.items.some((item) => item.title === draft)).toBe(false)
    const retrieved = await as(advisor, (tx) =>
      retrieveForQuestion(tx, advisor, { question: 'Absatzwege', queryVector }),
    )
    expect(retrieved.some((hit) => hit.title === draft)).toBe(false) // RAG: published only
  })

  it('never compares with vectors of another organization or another model', async () => {
    const queryVector = await embedQuery(app.db, southAdvisor, env, 'Moneten', fieldEmbedder())
    const south = await as(southAdvisor, (tx) =>
      retrieveForQuestion(tx, southAdvisor, { question: 'Moneten', queryVector }),
    )
    expect(south).toEqual([]) // northern vectors are invisible, southern ones do not exist

    const otherModel = await embedQuery(
      app.db,
      founder,
      env,
      'Moneten',
      fieldEmbedder({ model: 'fields-2' }),
    )
    expect(
      await as(founder, (tx) =>
        retrieveForQuestion(tx, founder, { question: 'Moneten', queryVector: otherModel }),
      ),
    ).toEqual([])
  })
})

describe('data class matrix and settings', () => {
  it('needs the release of the knowledge base for the provider', async () => {
    const external = fieldEmbedder({ id: 'mistral', external: true })
    expect(await resolveOrganizationEmbedder(app.db, advisor, env, external)).not.toBeNull()

    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        matrix: { mistral: { knowledge: false } },
      }),
    )
    expect(await resolveOrganizationEmbedder(app.db, advisor, env, external)).toBeNull()
    expect(await embedQuery(app.db, advisor, env, 'Moneten extern', external)).toBeNull()
    expect(
      await runKnowledgeIndexing({ db: app.db, ctx: advisor, env, provider: external }),
    ).toMatchObject({ embedded: 0 })
    expect(external.calls).toBe(0)

    // Choosing Mistral for the search while it may not see the knowledge base is refused.
    await expect(
      as(admin, (tx) =>
        updateAiSettings(tx, admin, env, {
          providerId: 'mock',
          embeddingProviderId: 'mistral',
          matrix: {},
        }),
      ),
    ).rejects.toMatchObject({ code: 'ai_embedding_knowledge_blocked' })

    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        matrix: { mistral: { knowledge: true } },
      }),
    )
  })

  it('tells users where the question goes and admins how far the index is', async () => {
    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        embeddingProviderId: 'mistral',
        matrix: {},
      }),
    )
    const status = await as(founder, (tx) => getAssistantStatus(tx, founder, env))
    expect(status.embedding).toEqual({ id: 'mistral', external: true })

    const settings = await as(admin, (tx) => getAiSettings(tx, admin, env))
    expect(settings.embedding.choice).toBe('mistral')
    expect(settings.embedding.coverage).toMatchObject({ embedded: 0 }) // not indexed with mistral-embed

    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        embeddingProviderId: 'none',
        matrix: {},
      }),
    )
    expect((await as(founder, (tx) => getAssistantStatus(tx, founder, env))).embedding).toBeNull()
    expect((await as(admin, (tx) => getAiSettings(tx, admin, env))).embedding).toMatchObject({
      choice: 'none',
      coverage: null,
    })
    // Off means off: no vector, no model call.
    expect(await embedQuery(app.db, founder, env, 'Moneten aus')).toBeNull()

    await expect(
      as(admin, (tx) =>
        updateAiSettings(tx, admin, env, {
          providerId: 'mock',
          embeddingProviderId: 'local',
          matrix: {},
        }),
      ),
    ).rejects.toMatchObject({ code: 'ai_provider_not_configured' })

    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        embeddingProviderId: 'mock',
        matrix: {},
      }),
    )
  })
})
