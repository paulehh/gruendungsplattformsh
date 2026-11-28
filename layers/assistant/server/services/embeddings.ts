import type { Database } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { DomainError } from '#layers/core/shared/errors'
import type { QueryVector } from '#layers/knowledge/server/services/embedder'
import {
  listChunksToEmbed,
  storeChunkEmbeddings,
} from '#layers/knowledge/server/services/embeddings'
import type { DataClass } from '../../shared/data-policy'
import { EMBEDDING_OFF, resolveMatrix } from '../../shared/data-policy'
import { createPseudonymizer } from '../../shared/pseudonym'
import { aiAuditLog, aiDataPolicy, aiSettings } from '../db/schema'
import type { EmbeddingProvider } from '../providers/embeddings'
import { createEmbeddingProvider, resolveEmbeddingChoice } from '../providers/embeddings'
import { AiProviderError } from '../providers/types'
import { loadKnownPeople } from './pseudonyms'

/**
 * Gateway for embeddings – the counterpart of `runAi` (ADR 0016). Nothing
 * else computes vectors. Every call acts for a person, needs the
 * organization's release of the class `knowledge` for the provider (the
 * index consists of knowledge base content) and writes one audit entry.
 */

export type EmbeddingPurpose = 'knowledge_index' | 'search'

const EMBEDDING_PROMPT = { id: 'embedding', version: 1 } as const

/** The provider an organization uses for the semantic search, or `null` when it is off. */
export async function resolveOrganizationEmbedder(
  db: Database,
  ctx: RequestContext,
  env: Env,
  override?: EmbeddingProvider,
): Promise<EmbeddingProvider | null> {
  if (!ctx.isModuleEnabled('assistant') || !ctx.isModuleEnabled('knowledge')) return null
  const config = await withTenant(db, ctx.scope, async (tx) => {
    const [settings] = await tx
      .select({ embeddingProviderId: aiSettings.embeddingProviderId })
      .from(aiSettings)
    const policyRows = await tx
      .select({
        providerId: aiDataPolicy.providerId,
        dataClass: aiDataPolicy.dataClass,
        allowed: aiDataPolicy.allowed,
      })
      .from(aiDataPolicy)
    return { chosen: settings?.embeddingProviderId ?? null, policyRows }
  })
  let provider = override
  if (!provider) {
    const choice = resolveEmbeddingChoice(env, config.chosen)
    if (choice === EMBEDDING_OFF) return null
    provider = createEmbeddingProvider(env, choice)
  }
  // Without the knowledge base there is nothing to compare a query with.
  return resolveMatrix(provider.info, config.policyRows).knowledge ? provider : null
}

export interface EmbeddingRunInput {
  purpose: EmbeddingPurpose
  /** `dataClass: null` marks the person's own input (a search query). */
  items: Array<{ text: string; dataClass: DataClass | null; ref?: { type: string; id: string } }>
}

/** Computes vectors and writes the audit entry – also when the provider fails. */
export async function runEmbedding(
  db: Database,
  ctx: RequestContext,
  provider: EmbeddingProvider,
  input: EmbeddingRunInput,
): Promise<number[][]> {
  const startedAt = Date.now()
  const dataClasses = [
    ...new Set(input.items.flatMap((item) => (item.dataClass ? [item.dataClass] : []))),
  ]
  // H10: external embedders get names and contact data as placeholders. No
  // mapping back is needed – vectors carry no text.
  let texts = input.items.map((item) => item.text)
  let pseudonymized = false
  if (provider.info.external) {
    const { pseudonymize, people } = await withTenant(db, ctx.scope, async (tx) => {
      const [settings] = await tx.select({ pseudonymize: aiSettings.pseudonymize }).from(aiSettings)
      const enabled = settings?.pseudonymize ?? true
      return {
        pseudonymize: enabled,
        people: enabled ? await loadKnownPeople(tx, ctx.organization.id) : [],
      }
    })
    if (pseudonymize) {
      const pseudonyms = createPseudonymizer(people)
      texts = texts.map((text) => pseudonyms.pseudonymize(text))
      pseudonymized = pseudonyms.count > 0
    }
  }
  const audit = (status: 'ok' | 'error', inputTokens: number | null) =>
    withTenant(db, ctx.scope, (tx) =>
      tx.insert(aiAuditLog).values({
        organizationId: ctx.organization.id,
        userId: ctx.user.id,
        purpose: input.purpose,
        providerId: provider.info.id,
        model: provider.info.model,
        external: provider.info.external,
        dataClasses,
        blockedDataClasses: [],
        recordRefs: input.items.flatMap((item) => (item.ref ? [item.ref] : [])),
        promptId: EMBEDDING_PROMPT.id,
        promptVersion: EMBEDDING_PROMPT.version,
        inputTokens,
        outputTokens: null,
        durationMs: Date.now() - startedAt,
        status,
        pseudonymized,
      }),
    )
  try {
    const result = await provider.embed(texts)
    if (result.vectors.length !== input.items.length) {
      throw new AiProviderError('ai_unavailable', 'Vector count does not match')
    }
    await audit('ok', result.inputTokens)
    return result.vectors
  } catch (error) {
    await audit('error', null)
    if (error instanceof AiProviderError) {
      throw new DomainError(error.code, error.code === 'ai_rate_limited' ? 429 : 502)
    }
    throw error
  }
}

/** Recently embedded queries: paging through results must not call the model again. */
const QUERY_CACHE_SIZE = 200
const QUERY_CACHE_TTL_MS = 10 * 60_000
const queryCache = new Map<string, { vector: number[]; at: number }>()

export function clearQueryCache(): void {
  queryCache.clear()
}

/**
 * Vector of a search query for the knowledge base, or `null` when the
 * semantic search is off. Throws on provider failures (the knowledge
 * registry turns that into a full-text fallback).
 */
export async function embedQuery(
  db: Database,
  ctx: RequestContext,
  env: Env,
  text: string,
  override?: EmbeddingProvider,
): Promise<QueryVector | null> {
  const provider = await resolveOrganizationEmbedder(db, ctx, env, override)
  if (!provider) return null
  const query = text.trim().slice(0, 2000)
  const key = `${ctx.organization.id}\u0000${provider.info.id}\u0000${provider.info.model}\u0000${query}`
  const cached = queryCache.get(key)
  const toVector = (vector: number[]): QueryVector => ({
    model: provider.info.model,
    vector,
    minSimilarity: provider.minSimilarity,
    external: provider.info.external,
  })
  if (cached && Date.now() - cached.at < QUERY_CACHE_TTL_MS) return toVector(cached.vector)

  const [vector] = await runEmbedding(db, ctx, provider, {
    purpose: 'search',
    items: [{ text: query, dataClass: null }],
  })
  queryCache.delete(key)
  queryCache.set(key, { vector: vector!, at: Date.now() })
  if (queryCache.size > QUERY_CACHE_SIZE) queryCache.delete(queryCache.keys().next().value!)
  return toVector(vector!)
}

export interface IndexingResult {
  model: string | null
  embedded: number
  /** More chunks are waiting than one run handles (`maxBatches`). */
  remaining: boolean
}

/**
 * Brings the vectors of the knowledge base up to date for the person in
 * `ctx` (an editor). Model calls run between short transactions.
 */
export async function runKnowledgeIndexing(options: {
  db: Database
  ctx: RequestContext
  env: Env
  provider?: EmbeddingProvider
  batchSize?: number
  maxBatches?: number
}): Promise<IndexingResult> {
  const { db, ctx } = options
  if (!ctx.canAccess('knowledge.article.manage'))
    return { model: null, embedded: 0, remaining: false }
  const provider = await resolveOrganizationEmbedder(db, ctx, options.env, options.provider)
  if (!provider) return { model: null, embedded: 0, remaining: false }

  const model = provider.info.model
  const batchSize = options.batchSize ?? 32
  let embedded = 0
  for (let batch = 0; batch < (options.maxBatches ?? 50); batch++) {
    const chunks = await withTenant(db, ctx.scope, (tx) =>
      listChunksToEmbed(tx, ctx, model, batchSize),
    )
    if (chunks.length === 0) return { model, embedded, remaining: false }
    const vectors = await runEmbedding(db, ctx, provider, {
      purpose: 'knowledge_index',
      items: chunks.map((chunk) => ({
        text: chunk.text,
        dataClass: 'knowledge',
        ref: { type: 'knowledge_chunk', id: chunk.id },
      })),
    })
    embedded += await withTenant(db, ctx.scope, (tx) =>
      storeChunkEmbeddings(
        tx,
        ctx,
        model,
        chunks.map((chunk, index) => ({ id: chunk.id, vector: vectors[index]! })),
      ),
    )
  }
  return { model, embedded, remaining: true }
}
