import type { ProviderInfo } from '../../shared/data-policy'
import type { AiProvider, AiRequest, AiResponse } from './types'
import { AiProviderError } from './types'

interface ChatCompletion {
  model?: string
  choices?: Array<{ message?: { content?: string | null } }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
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
}): AiProvider {
  const url = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`
  return {
    info: options.info,
    async generate(request: AiRequest): Promise<AiResponse> {
      let response: Response
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: options.info.model,
            messages: [{ role: 'system', content: request.system }, ...request.messages],
            max_tokens: request.maxTokens ?? 2000,
            stream: false,
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
        })
      } catch (error) {
        throw new AiProviderError('ai_unavailable', (error as Error).message)
      }
      if (response.status === 401 || response.status === 403) {
        throw new AiProviderError('ai_misconfigured', `HTTP ${response.status}`)
      }
      if (response.status === 429) throw new AiProviderError('ai_rate_limited', 'HTTP 429')
      if (!response.ok) throw new AiProviderError('ai_unavailable', `HTTP ${response.status}`)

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
  }
}
