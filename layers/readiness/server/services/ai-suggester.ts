import type { AiProvider } from '#layers/assistant/server/providers/types'
import { runAi } from '#layers/assistant/server/services/ai'
import type { ContextItem } from '#layers/assistant/shared/data-policy'
import type { Database } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import type { KnowledgeHit } from '#layers/knowledge/server/services/search'
import { findArticlesForReadiness } from '#layers/knowledge/server/services/search'
import type { AiSuggester, AiSuggestionRequest } from '../../shared/ai'
import { parseSuggestionOutput } from '../../shared/ai-output'
import type { SuggestionSourceRef } from '../../shared/types'
import { nextLevelSuggestionsPrompt } from '../prompts/next-level-suggestions'

const ARTICLES_PER_DIMENSION = 2

/**
 * AI suggestions for the next readiness level, grounded in the knowledge
 * base. Goes through the assistant's gateway (`runAi`): the team's rationales
 * are only sent if the data class matrix and the team's opt-in allow it.
 */
export function createAiSuggester(
  db: Database,
  ctx: RequestContext,
  env: Env,
  options: { provider?: AiProvider } = {},
): AiSuggester {
  return async (request: AiSuggestionRequest) => {
    // Articles linked to the next level of each dimension. `forFounders`: the
    // suggestions are released to the team, so no advisors-only sources.
    const hitsByDimension = await withTenant(db, ctx.scope, async (tx) => {
      const result = new Map<string, KnowledgeHit[]>()
      for (const dimension of request.dimensions) {
        result.set(
          dimension.dimensionId,
          await findArticlesForReadiness(tx, ctx, {
            dimensionKey: dimension.key,
            level: dimension.nextLevel.level,
            limit: ARTICLES_PER_DIMENSION,
            forFounders: true,
          }),
        )
      }
      return result
    })

    const articles = new Map<string, KnowledgeHit>()
    for (const hits of hitsByDimension.values())
      for (const hit of hits) articles.set(hit.articleId, hit)
    if (articles.size === 0) return []

    const context: ContextItem[] = [
      ...[...articles.values()].map((hit): ContextItem => ({
        dataClass: 'knowledge',
        ref: { type: 'knowledge_article', id: hit.articleId },
        title: hit.title,
        text: hit.excerpt || hit.summary,
      })),
      ...request.dimensions.flatMap((dimension): ContextItem[] => {
        const parts = [
          dimension.selfRationale && `Team: ${dimension.selfRationale}`,
          dimension.externalRationale && `Beratung: ${dimension.externalRationale}`,
        ].filter(Boolean)
        return parts.length
          ? [
              {
                dataClass: 'team_internal',
                teamId: request.teamId,
                area: 'readiness',
                ref: { type: 'readiness_rationale', id: `${request.teamId}:${dimension.key}` },
                title: dimension.key,
                text: parts.join(' | '),
              },
            ]
          : []
      }),
    ]

    const numbered = new Map<number, SuggestionSourceRef>()
    const result = await runAi(db, ctx, env, {
      purpose: 'readiness_suggestions',
      prompt: nextLevelSuggestionsPrompt,
      // Stored suggestions are shared content: default language of the organization.
      locale: ctx.organization.defaultLocale,
      context,
      provider: options.provider,
      maxTokens: 3000,
      build: (allowed) => {
        // Number only the sources that passed the policy.
        const numberOf = new Map<string, number>()
        allowed
          .filter((item) => item.dataClass === 'knowledge')
          .forEach((item, index) => {
            const hit = articles.get(item.ref.id)!
            numberOf.set(hit.articleId, index + 1)
            numbered.set(index + 1, { articleId: hit.articleId, slug: hit.slug, title: hit.title })
          })
        const rationales = new Map(
          allowed
            .filter((item) => item.dataClass === 'team_internal')
            .map((item) => [item.title, item.text]),
        )
        const dimensions = request.dimensions.map((dimension) => {
          const sourceNumbers = (hitsByDimension.get(dimension.dimensionId) ?? []).flatMap(
            (hit) => {
              const number = numberOf.get(hit.articleId)
              return number ? [number] : []
            },
          )
          return { dimension, sourceNumbers }
        })
        const lines = dimensions.map(({ dimension, sourceNumbers }) =>
          [
            `- key=${dimension.key} | ${dimension.name} | Stufe ${dimension.currentLevel} → Stufe ${dimension.nextLevel.level} „${dimension.nextLevel.title}“: ${dimension.nextLevel.description}`,
            `  Kriterien: ${dimension.nextLevel.criteria.join('; ')}`,
            rationales.has(dimension.key)
              ? `  Einschätzungen: ${rationales.get(dimension.key)}`
              : null,
            `  Passende Quellen: ${sourceNumbers.length ? sourceNumbers.map((n) => `[${n}]`).join(', ') : 'keine'}`,
          ]
            .filter(Boolean)
            .join('\n'),
        )
        const sources = [...numbered.entries()].map(([number, source]) => {
          const hit = articles.get(source.articleId)!
          return `[${number}] ${hit.title}\n${hit.excerpt || hit.summary}`
        })
        return {
          messages: [
            {
              role: 'user',
              content: `Team: ${request.teamName}\n\nDimensionen:\n${lines.join('\n')}\n\nQuellen:\n${sources.join('\n\n')}`,
            },
          ],
          hint: {
            kind: 'suggestions',
            items: dimensions.map(({ dimension, sourceNumbers }) => ({
              dimensionKey: dimension.key,
              teamName: request.teamName,
              nextLevel: dimension.nextLevel.level,
              nextTitle: dimension.nextLevel.title,
              articles: sourceNumbers.map((number) => ({
                index: number,
                title: numbered.get(number)!.title,
              })),
            })),
          },
        }
      },
    })
    if (result.refused) return []
    return parseSuggestionOutput(result.text, request, numbered)
  }
}
