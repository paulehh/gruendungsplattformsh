import type { SuggestionSourceRef } from './types'

/**
 * Contract between the readiness module and whoever generates AI suggestions
 * (the assistant layer). Readiness never talks to an AI provider itself.
 */
export interface AiSuggestionRequest {
  teamId: string
  teamName: string
  dimensions: Array<{
    dimensionId: string
    key: string
    name: string
    currentLevel: number
    nextLevel: { level: number; title: string; description: string; criteria: string[] }
    /** Rationales of the assessments, so recommendations can address the actual gaps. */
    selfRationale: string
    externalRationale: string
  }>
}

export interface AiSuggestionResult {
  dimensionId: string
  targetLevel: number
  title: string
  description: string
  /** Knowledge base articles the recommendation is grounded in. */
  sources: SuggestionSourceRef[]
}

export type AiSuggester = (request: AiSuggestionRequest) => Promise<AiSuggestionResult[]>
