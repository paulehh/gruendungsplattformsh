import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadEnv } from '../../../core/server/env'
import {
  createEmbeddingProvider,
  createOpenAiCompatibleEmbedder,
  listEmbeddingProviders,
  resolveEmbeddingChoice,
} from '../../server/providers/embeddings'
import {
  cosineSimilarity,
  MOCK_EMBEDDING_DIMENSIONS,
  mockEmbedding,
  mockTokens,
} from '../../server/providers/mock-embedding'
import { AiProviderError } from '../../server/providers/types'

const baseEnv = { DATABASE_URL: 'postgres://x', BETTER_AUTH_SECRET: 'x'.repeat(32) }
const env = (extra: Record<string, string> = {}) => loadEnv({ ...baseEnv, ...extra })

describe('demo embedding (character trigrams)', () => {
  it('is deterministic, normalized and has a fixed dimension', () => {
    const a = mockEmbedding('Finanzierung der Gründung')
    expect(a).toHaveLength(MOCK_EMBEDDING_DIMENSIONS)
    expect(mockEmbedding('Finanzierung der Gründung')).toEqual(a)
    expect(Math.hypot(...a)).toBeCloseTo(1, 6)
    expect(mockEmbedding('und der die')).toEqual(Array(MOCK_EMBEDDING_DIMENSIONS).fill(0))
  })

  it('folds umlauts and drops stop words', () => {
    expect(mockTokens('Die Gründung für Gießen')).toEqual(['gruendung', 'giessen'])
  })

  it('rates similar spelling higher than unrelated text', () => {
    const query = mockEmbedding('Gründungsfinanzierung')
    const related = mockEmbedding('Finanzierung einer Gründung')
    const unrelated = mockEmbedding('Kundeninterviews führen')
    expect(cosineSimilarity(query, related)).toBeGreaterThan(0.3)
    expect(cosineSimilarity(query, unrelated)).toBeLessThan(cosineSimilarity(query, related))
  })
})

describe('provider choice', () => {
  it('lists Claude nowhere: embeddings come from the local model or Mistral', () => {
    expect(listEmbeddingProviders(env()).map((provider) => provider.id)).toEqual([
      'mock',
      'local',
      'mistral',
    ])
  })

  it('uses the choice if configured, else the platform default, else off', () => {
    const configured = env({
      AI_LOCAL_BASE_URL: 'http://localhost:11434/v1',
      AI_LOCAL_EMBEDDING_MODEL: 'bge-m3',
    })
    expect(resolveEmbeddingChoice(configured, 'local')).toBe('local')
    expect(resolveEmbeddingChoice(configured, 'none')).toBe('none')
    // Mistral has no key → platform default (mock).
    expect(resolveEmbeddingChoice(configured, 'mistral')).toBe('mock')
    expect(resolveEmbeddingChoice(env({ AI_DEFAULT_EMBEDDING_PROVIDER: 'none' }), null)).toBe(
      'none',
    )
    expect(resolveEmbeddingChoice(env({ AI_DEFAULT_EMBEDDING_PROVIDER: 'mistral' }), null)).toBe(
      'none',
    )
    expect(resolveEmbeddingChoice(env(), 'anthropic')).toBe('mock')
  })

  it('takes the threshold from the environment when set', () => {
    expect(createEmbeddingProvider(env(), 'mock').minSimilarity).toBe(0.34)
    expect(
      createEmbeddingProvider(env({ AI_EMBEDDING_MIN_SIMILARITY: '0.6' }), 'mock').minSimilarity,
    ).toBe(0.6)
    expect(
      createEmbeddingProvider(env({ AI_EMBEDDING_MIN_SIMILARITY: '' }), 'mock').minSimilarity,
    ).toBe(0.34)
  })
})

describe('OpenAI-compatible embedder', () => {
  const info = { id: 'local' as const, model: 'bge-m3', external: false, configured: true }
  afterEach(() => vi.unstubAllGlobals())

  it('batches requests, orders vectors by index and sums tokens', async () => {
    const bodies: Array<{ model: string; input: string[] }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as { model: string; input: string[] }
        bodies.push(body)
        const data = body.input
          .map((text, index) => ({ index, embedding: [text.length, 1] }))
          .reverse()
        return new Response(JSON.stringify({ data, usage: { prompt_tokens: body.input.length } }))
      }),
    )
    const embedder = createOpenAiCompatibleEmbedder({
      info,
      baseUrl: 'http://localhost:11434/v1/',
      minSimilarity: 0.45,
    })
    const texts = Array.from({ length: 20 }, (_, index) => 'x'.repeat(index + 1))
    const result = await embedder.embed(texts)
    expect(bodies.map((body) => body.input.length)).toEqual([16, 4])
    expect(bodies[0]!.model).toBe('bge-m3')
    expect(result.vectors.map((vector) => vector[0])).toEqual(texts.map((text) => text.length))
    expect(result.inputTokens).toBe(20)
  })

  it('classifies failures and rejects malformed answers', async () => {
    const embedder = createOpenAiCompatibleEmbedder({
      info,
      baseUrl: 'http://x',
      minSimilarity: 0.5,
    })
    const answer = (status: number, body: unknown) =>
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(body), { status })),
      )

    answer(401, {})
    await expect(embedder.embed(['a'])).rejects.toMatchObject({ code: 'ai_misconfigured' })
    answer(429, {})
    await expect(embedder.embed(['a'])).rejects.toMatchObject({ code: 'ai_rate_limited' })
    answer(200, { data: [{ index: 0, embedding: ['nope'] }] })
    await expect(embedder.embed(['a'])).rejects.toBeInstanceOf(AiProviderError)
    answer(200, { data: [] })
    await expect(embedder.embed(['a'])).rejects.toMatchObject({ code: 'ai_unavailable' })
  })
})
