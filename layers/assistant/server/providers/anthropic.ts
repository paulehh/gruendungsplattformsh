import Anthropic from '@anthropic-ai/sdk'
import type { AiProvider, AiRequest, AiResponse, AiStreamOptions } from './types'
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
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

interface FinalMessage {
  model: string
  stop_reason: string | null
  content: Array<{ type: string; text?: string }>
  usage: { input_tokens: number; output_tokens: number }
}

/**
 * Check the stop reason before reading content: a refusal of the whole chain
 * (fallback included) has no usable answer – partial streamed text is
 * discarded as well.
 */
function toResponse(message: FinalMessage): AiResponse {
  const refused = message.stop_reason === 'refusal'
  let text = ''
  for (const block of message.content) {
    if (block.type === 'text' && block.text) text += block.text
  }
  return {
    text: refused ? '' : text,
    model: message.model,
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    refused,
  }
}

function classify(error: unknown, signal?: AbortSignal): never {
  if (error instanceof Anthropic.APIUserAbortError || signal?.aborted) {
    throw new AiProviderError('ai_cancelled', 'aborted')
  }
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

/** Claude API adapter on the official SDK. `fetch` is a test seam. */
export function createAnthropicProvider(options: {
  apiKey: string
  model: string
  fetch?: typeof fetch
}): AiProvider {
  const client = new Anthropic({ apiKey: options.apiKey, fetch: options.fetch })
  const withFallback = SERVER_SIDE_FALLBACK.has(options.model)
  const paramsOf = (request: AiRequest) => ({
    model: options.model,
    max_tokens: request.maxTokens ?? 16000,
    system: request.system,
    messages: request.messages,
  })

  return {
    info: { id: 'anthropic', model: options.model, external: true, configured: true },

    async generate(request: AiRequest): Promise<AiResponse> {
      try {
        const response = withFallback
          ? await client.beta.messages.create({
              ...paramsOf(request),
              betas: [FALLBACK_BETA],
              fallbacks: 'default',
            })
          : await client.messages.create(paramsOf(request))
        return toResponse(response)
      } catch (error) {
        classify(error)
      }
    },

    /**
     * Streams the text. With a server-side fallback a decline mid-stream keeps
     * the partial text and the fallback model continues on the same stream;
     * only a refusal of the whole chain ends without an answer.
     */
    async stream(request: AiRequest, { onText, signal }: AiStreamOptions): Promise<AiResponse> {
      try {
        if (withFallback) {
          const stream = client.beta.messages.stream(
            { ...paramsOf(request), betas: [FALLBACK_BETA], fallbacks: 'default' },
            { signal },
          )
          stream.on('text', (delta) => onText(delta))
          return toResponse(await stream.finalMessage())
        }
        const stream = client.messages.stream(paramsOf(request), { signal })
        stream.on('text', (delta) => onText(delta))
        return toResponse(await stream.finalMessage())
      } catch (error) {
        classify(error, signal)
      }
    },
  }
}
