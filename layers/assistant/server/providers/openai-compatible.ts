import type { ProviderInfo } from '../../shared/data-policy'
import { readSse } from '../../shared/sse'
import type { AiProvider, AiRequest, AiResponse, AiStreamOptions } from './types'
import { AiProviderError } from './types'

interface Usage {
  prompt_tokens?: number
  completion_tokens?: number
}

interface ChatCompletion {
  model?: string
  choices?: Array<{ message?: { content?: string | null } }>
  usage?: Usage
}

interface ChatCompletionChunk {
  model?: string
  choices?: Array<{ delta?: { content?: string | null } }>
  usage?: Usage | null
}

function checkStatus(response: Response): void {
  if (response.status === 401 || response.status === 403) {
    throw new AiProviderError('ai_misconfigured', `HTTP ${response.status}`)
  }
  if (response.status === 429) throw new AiProviderError('ai_rate_limited', 'HTTP 429')
  if (!response.ok) throw new AiProviderError('ai_unavailable', `HTTP ${response.status}`)
}

/**
 * Adapter for every backend that speaks the OpenAI chat completions format:
 * self-hosted models (Ollama, vLLM, …) and the Mistral API.
 */
export function createOpenAiCompatibleProvider(options: {
  info: ProviderInfo
  baseUrl: string
  apiKey?: string
  timeoutMs?: number
  /**
   * Asks for token counts in the last stream chunk (`stream_options`). Not
   * every backend accepts the field, so it is opt-in.
   */
  streamUsage?: boolean
}): AiProvider {
  const url = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const timeoutMs = options.timeoutMs ?? 120_000

  async function post(
    request: AiRequest,
    stream: boolean,
    signal: AbortSignal,
    user?: AbortSignal,
  ) {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(stream ? { accept: 'text/event-stream' } : {}),
          ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: options.info.model,
          messages: [{ role: 'system', content: request.system }, ...request.messages],
          max_tokens: request.maxTokens ?? 2000,
          stream,
          ...(stream && options.streamUsage ? { stream_options: { include_usage: true } } : {}),
        }),
        signal,
      })
    } catch (error) {
      if (user?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
      throw new AiProviderError('ai_unavailable', (error as Error).message)
    }
  }

  return {
    info: options.info,
    async generate(request: AiRequest): Promise<AiResponse> {
      const response = await post(request, false, AbortSignal.timeout(timeoutMs))
      checkStatus(response)

      const data = (await response.json()) as ChatCompletion
      const text = data.choices?.[0]?.message?.content
      if (typeof text !== 'string')
        throw new AiProviderError('ai_unavailable', 'Unexpected response format')
      return {
        text,
        model: data.model ?? options.info.model,
        inputTokens: data.usage?.prompt_tokens ?? null,
        outputTokens: data.usage?.completion_tokens ?? null,
        refused: false,
      }
    },

    async stream(request: AiRequest, { onText, signal }: AiStreamOptions): Promise<AiResponse> {
      const timeout = AbortSignal.timeout(timeoutMs)
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
      const response = await post(request, true, combined, signal)
      checkStatus(response)
      if (!response.body) throw new AiProviderError('ai_unavailable', 'Empty stream')

      let text = ''
      let model = options.info.model
      let usage: Usage | null = null
      try {
        await readSse(response.body, ({ data }) => {
          if (data === '[DONE]') return
          let chunk: ChatCompletionChunk
          try {
            chunk = JSON.parse(data) as ChatCompletionChunk
          } catch {
            throw new AiProviderError('ai_unavailable', 'Unexpected stream format')
          }
          if (chunk.model) model = chunk.model
          if (chunk.usage) usage = chunk.usage
          const delta = chunk.choices?.[0]?.delta?.content
          if (typeof delta === 'string' && delta) {
            text += delta
            onText(delta)
          }
        })
      } catch (error) {
        if (signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
        if (error instanceof AiProviderError) throw error
        throw new AiProviderError('ai_unavailable', (error as Error).message)
      }
      if (signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
      const counted = usage as Usage | null
      return {
        text,
        model,
        inputTokens: counted?.prompt_tokens ?? null,
        outputTokens: counted?.completion_tokens ?? null,
        refused: false,
      }
    },
  }
}
