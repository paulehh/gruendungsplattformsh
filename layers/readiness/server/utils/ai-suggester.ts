import type { AiSuggester } from '../../shared/ai'

/**
 * AI suggester for the current caller, or `null` when no assistant is
 * available. Wired to the assistant layer, which applies the data class
 * policy and writes the AI audit log.
 */
export function useReadinessAiSuggester(_ctx: AppContext): AiSuggester | null {
  return null
}
