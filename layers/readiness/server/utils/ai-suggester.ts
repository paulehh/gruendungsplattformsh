import { useEnv } from '#layers/core/server/env'
import type { AiSuggester } from '../../shared/ai'
import { createAiSuggester } from '../services/ai-suggester'

/**
 * AI suggester for the current caller, or `null` when the organization has
 * switched off the assistant or the knowledge base. The call itself goes
 * through the assistant's policy-checked gateway and is rate limited.
 */
export function useReadinessAiSuggester(ctx: AppContext): AiSuggester | null {
  if (!ctx.isModuleEnabled('assistant') || !ctx.isModuleEnabled('knowledge')) return null
  const env = useEnv()
  const suggester = createAiSuggester(useDb(), ctx, env)
  return (request) => {
    assertRateLimit(`ai:${ctx.user.id}`, env.AI_RATE_LIMIT_MAX)
    return suggester(request)
  }
}
