import type { AiSuggestionResult } from '../../../../../../shared/ai'
import { suggestionGenerateSchema } from '../../../../../../shared/types'
import { prepareSuggestions, storeSuggestions } from '../../../../../services/suggestions'

/**
 * Generates suggestions for the next level: rule-based from the criteria of
 * the next level, plus AI recommendations grounded in the knowledge base.
 * The AI call runs between two short transactions, never inside one.
 */
export default defineContextHandler(
  { module: 'readiness', access: 'readiness.suggestion.manage' },
  async ({ event, ctx }) => {
    const { includeAi } = await parseBody(event, suggestionGenerateSchema)
    const roundId = uuidParam(event, 'id')
    const context = await withTenant(ctx.scope, (db) => prepareSuggestions(db, ctx, roundId))

    let aiResults: AiSuggestionResult[] = []
    let aiStatus: 'used' | 'skipped' | 'failed' = 'skipped'
    if (includeAi && context.aiRequest) {
      const suggester = useReadinessAiSuggester(ctx)
      if (suggester) {
        try {
          aiResults = await suggester(context.aiRequest)
          aiStatus = 'used'
        } catch (error) {
          // Rule-based suggestions must not fail because the AI is unavailable.
          logger.warn('readiness.ai_suggestions_failed', { message: (error as Error).message })
          aiStatus = 'failed'
        }
      }
    }

    const result = await withTenant(ctx.scope, (db) =>
      storeSuggestions(db, ctx, context, aiResults),
    )
    return { ...result, aiStatus }
  },
)
