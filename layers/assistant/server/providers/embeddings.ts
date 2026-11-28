import type { Env } from '#layers/core/server/env'
import type { EmbeddingChoice, EmbeddingProviderId, ProviderInfo } from '../../shared/data-policy'
import { EMBEDDING_OFF, EMBEDDING_PROVIDER_IDS } from '../../shared/data-policy'
import { MOCK_EMBEDDING_MODEL, mockEmbedding } from './mock-embedding'
import { AiProviderError } from './types'

const MISTRAL_BASE_URL = 'https://api.mistral.ai/v1'
const BATCH_SIZE = 16

export interface EmbeddingProviderInfo extends ProviderInfo {
  id: EmbeddingProviderId
}

export interface EmbeddingResult {
  vectors: number[][]
  inputTokens: number | null
}

/** Computes vectors for texts. Only called through the gateway in services/embeddings.ts. */
export interface EmbeddingProvider {
  info: EmbeddingProviderInfo
  /**
   * Cosine similarity from which a vector hit counts as related. The scale
   * differs per model, so this is a heuristic per model (ADR 0016).
   */
  minSimilarity: number
  embed(texts: string[]): Promise<EmbeddingResult>
}

/**
 * Similarity thresholds per provider. `local` was calibrated with bge-m3 on
 * the demo knowledge base (fitting articles 0.52–0.60, questions without any
 * fitting article ≤ 0.37); `mistral` is not calibrated yet.
 * `AI_EMBEDDING_MIN_SIMILARITY` overrides all of them.
 */
const DEFAULT_MIN_SIMILARITY: Record<EmbeddingProviderId, number> = {
  mock: 0.34,
  local: 0.5,
  mistral: 0.72,
}

export function listEmbeddingProviders(env: Env): EmbeddingProviderInfo[] {
  return [
    { id: 'mock', model: MOCK_EMBEDDING_MODEL, external: false, configured: true },
    {
      id: 'local',
      model: env.AI_LOCAL_EMBEDDING_MODEL ?? '',
      external: false,
      configured: Boolean(env.AI_LOCAL_BASE_URL && env.AI_LOCAL_EMBEDDING_MODEL),
    },
    {
      id: 'mistral',
      model: env.MISTRAL_EMBEDDING_MODEL,
      external: true,
      configured: Boolean(env.MISTRAL_API_KEY),
    },
  ]
}

export function isEmbeddingProviderId(value: string): value is EmbeddingProviderId {
  return (EMBEDDING_PROVIDER_IDS as readonly string[]).includes(value)
}

/**
 * What an organization ends up with: its choice if usable ("none" switches
 * the semantic search off), else the platform default, else off.
 */
export function resolveEmbeddingChoice(
  env: Env,
  chosen: string | null | undefined,
): EmbeddingChoice {
  const configured = new Set(
    listEmbeddingProviders(env)
      .filter((provider) => provider.configured)
      .map((provider) => provider.id),
  )
  for (const candidate of [chosen, env.AI_DEFAULT_EMBEDDING_PROVIDER]) {
    if (candidate === EMBEDDING_OFF) return EMBEDDING_OFF
    if (candidate && isEmbeddingProviderId(candidate) && configured.has(candidate)) return candidate
  }
  return EMBEDDING_OFF
}

interface EmbeddingResponse {
  data?: Array<{ index?: number; embedding?: unknown }>
  usage?: { prompt_tokens?: number }
}

/** `/embeddings` in the OpenAI format: Ollama, vLLM and the Mistral API. */
export function createOpenAiCompatibleEmbedder(options: {
  info: EmbeddingProviderInfo
  baseUrl: string
  apiKey?: string
  minSimilarity: number
  timeoutMs?: number
}): EmbeddingProvider {
  const url = `${options.baseUrl.replace(/\/+$/, '')}/embeddings`

  async function embedBatch(texts: string[]): Promise<EmbeddingResult> {
    let response: Response
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
        },
        body: JSON.stringify({ model: options.info.model, input: texts }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
      })
    } catch (error) {
      throw new AiProviderError('ai_unavailable', (error as Error).message)
    }
    if (response.status === 401 || response.status === 403) {
      throw new AiProviderError('ai_misconfigured', `HTTP ${response.status}`)
    }
    if (response.status === 429) throw new AiProviderError('ai_rate_limited', 'HTTP 429')
    if (!response.ok) throw new AiProviderError('ai_unavailable', `HTTP ${response.status}`)

    const data = (await response.json()) as EmbeddingResponse
    const rows = [...(data.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    const vectors = rows.map((row) => row.embedding)
    if (
      vectors.length !== texts.length ||
      !vectors.every(
        (vector): vector is number[] =>
          Array.isArray(vector) && vector.length > 0 && vector.every(Number.isFinite),
      )
    ) {
      throw new AiProviderError('ai_unavailable', 'Unexpected response format')
    }
    return { vectors, inputTokens: data.usage?.prompt_tokens ?? null }
  }

  return {
    info: options.info,
    minSimilarity: options.minSimilarity,
    async embed(texts) {
      const vectors: number[][] = []
      let inputTokens: number | null = 0
      for (let start = 0; start < texts.length; start += BATCH_SIZE) {
        const result = await embedBatch(texts.slice(start, start + BATCH_SIZE))
        vectors.push(...result.vectors)
        inputTokens =
          inputTokens === null || result.inputTokens === null
            ? null
            : inputTokens + result.inputTokens
      }
      return { vectors, inputTokens }
    },
  }
}

export function createMockEmbedder(minSimilarity = DEFAULT_MIN_SIMILARITY.mock): EmbeddingProvider {
  return {
    info: { id: 'mock', model: MOCK_EMBEDDING_MODEL, external: false, configured: true },
    minSimilarity,
    async embed(texts) {
      return {
        vectors: texts.map(mockEmbedding),
        inputTokens: texts.reduce((sum, text) => sum + Math.ceil(text.length / 4), 0),
      }
    },
  }
}

export function createEmbeddingProvider(env: Env, id: EmbeddingProviderId): EmbeddingProvider {
  const info = listEmbeddingProviders(env).find((provider) => provider.id === id)!
  const minSimilarity = env.AI_EMBEDDING_MIN_SIMILARITY ?? DEFAULT_MIN_SIMILARITY[id]
  switch (id) {
    case 'local':
      return createOpenAiCompatibleEmbedder({
        info,
        baseUrl: env.AI_LOCAL_BASE_URL!,
        apiKey: env.AI_LOCAL_API_KEY,
        minSimilarity,
      })
    case 'mistral':
      return createOpenAiCompatibleEmbedder({
        info,
        baseUrl: MISTRAL_BASE_URL,
        apiKey: env.MISTRAL_API_KEY,
        minSimilarity,
      })
    default:
      return createMockEmbedder(minSimilarity)
  }
}
