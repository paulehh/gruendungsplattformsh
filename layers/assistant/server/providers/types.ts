import type { Locale } from '#layers/core/shared/locale'
import type { ProviderInfo } from '../../shared/data-policy'

export interface AiMessage {
  role: 'user' | 'assistant'
  content: string
}

/**
 * Structured view of the (already policy-filtered) context. Real providers
 * ignore it – they get the same information rendered into the messages. The
 * mock provider answers from it, so development and tests need no model.
 */
export type MockHint =
  | { kind: 'chat'; sources: Array<{ title: string; excerpt: string }>; teamFacts: string[] }
  | {
      kind: 'briefing'
      /** `section`: `profile`, `readiness`, `tasks`, `ip` or `advisory`. */
      items: Array<{ section: string; title: string; text: string }>
    }
  | {
      /** Short summary of a public text (news module). */
      kind: 'summary'
      title: string
      text: string
    }
  | {
      kind: 'suggestions'
      items: Array<{
        dimensionKey: string
        teamName: string
        nextLevel: number
        nextTitle: string
        articles: Array<{ index: number; title: string }>
      }>
    }

export interface AiRequest {
  system: string
  /** Language of the answer (M7) – real models read it from `system`, the demo model from here. */
  locale?: Locale
  messages: AiMessage[]
  maxTokens?: number
  hint?: MockHint
}

export interface AiResponse {
  text: string
  model: string
  inputTokens: number | null
  outputTokens: number | null
  /** The provider declined to answer (safety refusal). */
  refused: boolean
}

export interface AiStreamOptions {
  /** Called with each piece of text as the model writes it. */
  onText(delta: string): void
  /** Aborts the request; the provider then throws `ai_cancelled`. */
  signal?: AbortSignal
}

export interface AiProvider {
  info: ProviderInfo
  generate(request: AiRequest): Promise<AiResponse>
  /**
   * Same as `generate`, but hands out the text while it is written. The
   * resolved response holds the complete text (empty on a refusal).
   * Providers without it are called with `generate` (one piece at the end).
   */
  stream?(request: AiRequest, options: AiStreamOptions): Promise<AiResponse>
}

export type AiProviderErrorCode =
  'ai_unavailable' | 'ai_misconfigured' | 'ai_rate_limited' | 'ai_cancelled'

/** Failure of a provider, already classified for the caller. */
export class AiProviderError extends Error {
  readonly code: AiProviderErrorCode
  constructor(code: AiProviderErrorCode, message: string) {
    super(message)
    this.name = 'AiProviderError'
    this.code = code
  }
}
