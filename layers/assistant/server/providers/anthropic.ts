import Anthropic from '@anthropic-ai/sdk'
import type { AiProvider, AiRequest, AiResponse } from './types'
import { AiProviderError } from './types'

/**
 * Models for which the API can re-run a declined request on a fallback model
 * (server-side fallbacks). For these the fallback is switched on by default.
 */
const SERVER_SIDE_FALLBACK = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
])

/** Claude API adapter on the official SDK. */
export function createAnthropicProvider(options: { apiKey: string; model: string }): AiProvider {
  const client = new Anthropic({ apiKey: options.apiKey })
  return {
    info: { id: 'anthropic', model: options.model, external: true, configured: true },
    async generate(request: AiRequest): Promise<AiResponse> {
      const params = {
        model: options.model,
        max_tokens: request.maxTokens ?? 16000,
        system: request.system,
        messages: request.messages,
      }
      try {
        const response = SERVER_SIDE_FALLBACK.has(options.model)
          ? await client.beta.messages.create({
              ...params,
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default',
            })
          : await client.messages.create(params)
        // Check the stop reason before reading content: a refusal has no usable answer.
        const refused = response.stop_reason === 'refusal'
        let text = ''
        for (const block of response.content) {
          if (block.type === 'text') text += block.text
        }
        return {
          text: refused ? '' : text,
          model: response.model,
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          refused,
        }
      } catch (error) {
        if (
          error instanceof Anthropic.AuthenticationError ||
          error instanceof Anthropic.PermissionDeniedError
        ) {
          throw new AiProviderError('ai_misconfigured', `HTTP ${error.status}`)
        }
        if (error instanceof Anthropic.RateLimitError)
          throw new AiProviderError('ai_rate_limited', 'HTTP 429')
        if (error instanceof Anthropic.APIConnectionError)
          throw new AiProviderError('ai_unavailable', 'connection failed')
        if (error instanceof Anthropic.APIError)
          throw new AiProviderError('ai_unavailable', `HTTP ${error.status}`)
        throw error
      }
    },
  }
}
