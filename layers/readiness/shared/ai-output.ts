import { z } from 'zod'
import type { AiSuggestionRequest, AiSuggestionResult } from './ai'
import type { SuggestionSourceRef } from './types'

const outputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        dimensionKey: z.string(),
        title: z.string().trim().min(1),
        description: z.string().trim().default(''),
        sourceIds: z.array(z.number().int()).default([]),
      }),
    )
    .max(50),
})

export const MAX_AI_SUGGESTIONS_PER_DIMENSION = 2

/** Models like to wrap JSON in prose or code fences – take the outermost object. */
export function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('No JSON object in model output')
  return JSON.parse(text.slice(start, end + 1))
}

/**
 * Turns model output into suggestions. Everything the model says is checked
 * against what we asked for: unknown dimensions are dropped, source numbers
 * must exist, and a suggestion without a valid source is discarded – AI
 * recommendations are only shown with a source.
 */
export function parseSuggestionOutput(
  text: string,
  request: AiSuggestionRequest,
  sourcesByNumber: ReadonlyMap<number, SuggestionSourceRef>,
): AiSuggestionResult[] {
  const parsed = outputSchema.parse(extractJson(text))
  const perDimension = new Map<string, number>()
  const results: AiSuggestionResult[] = []
  for (const suggestion of parsed.suggestions) {
    const dimension = request.dimensions.find((entry) => entry.key === suggestion.dimensionKey)
    if (!dimension) continue
    const sources = [...new Set(suggestion.sourceIds)].flatMap((number) => {
      const source = sourcesByNumber.get(number)
      return source ? [source] : []
    })
    if (sources.length === 0) continue
    const used = perDimension.get(dimension.dimensionId) ?? 0
    if (used >= MAX_AI_SUGGESTIONS_PER_DIMENSION) continue
    perDimension.set(dimension.dimensionId, used + 1)
    results.push({
      dimensionId: dimension.dimensionId,
      targetLevel: dimension.nextLevel.level,
      title: suggestion.title.slice(0, 200),
      description: suggestion.description.slice(0, 4000),
      sources,
    })
  }
  return results
}
