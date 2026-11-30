import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAnthropicProvider } from '../../server/providers/anthropic'
import { createMockProvider } from '../../server/providers/mock'
import { createOpenAiCompatibleProvider } from '../../server/providers/openai-compatible'
import type { AiRequest } from '../../server/providers/types'
import { AiProviderError } from '../../server/providers/types'
import type { SseEvent } from '../../shared/sse'
import { createSseParser, readSse } from '../../shared/sse'

const encoder = new TextEncoder()

/** Body that hands out one piece per read and fails like `fetch` when the signal aborts. */
function streamOf(pieces: string[], signal?: AbortSignal | null): ReadableStream<Uint8Array> {
  let index = 0
  return new ReadableStream({
    start(controller) {
      signal?.addEventListener('abort', () =>
        controller.error(new DOMException('This operation was aborted', 'AbortError')),
      )
    },
    async pull(controller) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (signal?.aborted) return
      if (index < pieces.length) controller.enqueue(encoder.encode(pieces[index++]!))
      else controller.close()
    },
  })
}

const sse = (events: Array<{ event?: string; data: unknown }>) =>
  events.map(
    ({ event, data }) =>
      `${event ? `event: ${event}\n` : ''}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`,
  )

const request: AiRequest = {
  system: 'Sie sind ein Assistent.',
  messages: [{ role: 'user', content: 'Frage' }],
}

describe('SSE parser', () => {
  it('assembles events across chunk borders, line endings and comments', () => {
    const events: SseEvent[] = []
    const parser = createSseParser((event) => events.push(event))
    parser.push(': keep-alive\r\n\r\nevent: del')
    parser.push('ta\r\ndata: {"text":"Hal')
    parser.push('lo"}\r\n\r\ndata: eins\ndata: zwei\n\n')
    parser.push('data:ohne Leerzeichen')
    parser.end()
    expect(events).toEqual([
      { event: 'delta', data: '{"text":"Hallo"}' },
      { event: 'message', data: 'eins\nzwei' },
      { event: 'message', data: 'ohne Leerzeichen' },
    ])
  })

  it('reads a byte stream, also when a character is split between chunks', async () => {
    const bytes = encoder.encode('event: delta\ndata: Größe\n\n')
    const split = 20 // inside the two bytes of "ö"
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, split))
        controller.enqueue(bytes.slice(split))
        controller.close()
      },
    })
    const events: SseEvent[] = []
    await readSse(body, (event) => events.push(event))
    expect(events).toEqual([{ event: 'delta', data: 'Größe' }])
  })
})

describe('mock provider streaming', () => {
  const hint = {
    kind: 'chat' as const,
    sources: [
      { title: 'Kundeninterviews', excerpt: 'Fragen Sie nach Problemen. Nicht nach Wünschen.' },
    ],
    teamFacts: [],
  }

  it('hands out the same text as generate, piece by piece', async () => {
    const provider = createMockProvider()
    const pieces: string[] = []
    const streamed = await provider.stream!({ ...request, hint }, { onText: (d) => pieces.push(d) })
    const generated = await provider.generate({ ...request, hint })
    expect(pieces.length).toBeGreaterThan(5)
    expect(pieces.join('')).toBe(generated.text)
    expect(streamed.text).toBe(generated.text)
  })

  it('stops when the signal aborts', async () => {
    const provider = createMockProvider({ delayMs: 5 })
    const controller = new AbortController()
    const pieces: string[] = []
    const run = provider.stream!(
      { ...request, hint },
      {
        signal: controller.signal,
        onText: (delta) => {
          pieces.push(delta)
          if (pieces.length === 3) controller.abort()
        },
      },
    )
    await expect(run).rejects.toMatchObject({ code: 'ai_cancelled' })
    expect(pieces).toHaveLength(3)
  })
})

describe('OpenAI-compatible streaming (local models, Mistral)', () => {
  afterEach(() => vi.unstubAllGlobals())

  const chunks = sse([
    {
      data: {
        model: 'llama-x',
        choices: [{ index: 0, delta: { role: 'assistant', content: '' } }],
      },
    },
    { data: { choices: [{ index: 0, delta: { content: 'Hal' } }] } },
    { data: { choices: [{ index: 0, delta: { content: 'lo' } }] } },
    { data: { choices: [], usage: { prompt_tokens: 7, completion_tokens: 2 } } },
    { data: '[DONE]' },
  ])
  const provider = (streamUsage: boolean) =>
    createOpenAiCompatibleProvider({
      info: { id: 'local', model: 'llama', external: false, configured: true },
      baseUrl: 'http://models.internal/v1/',
      streamUsage,
    })

  it('reads Mistral content given as a list of parts – streamed and in one piece', async () => {
    // Newer Mistral models send typed parts; thinking parts are not part of the answer.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: string, init: RequestInit) =>
          new Response(
            streamOf(
              sse([
                {
                  data: {
                    choices: [
                      {
                        delta: {
                          content: [
                            { type: 'thinking', thinking: [{ type: 'text', text: 'Hmm' }] },
                            { type: 'text', text: 'Gerne' },
                          ],
                        },
                      },
                    ],
                  },
                },
                { data: { choices: [{ delta: { content: ', hier' } }] } },
                { data: '[DONE]' },
              ]),
              init.signal,
            ),
          ),
      ),
    )
    const pieces: string[] = []
    const streamed = await provider(false).stream!(request, { onText: (d) => pieces.push(d) })
    expect(pieces).toEqual(['Gerne', ', hier'])
    expect(streamed.text).toBe('Gerne, hier')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          model: 'mistral-large',
          choices: [{ message: { content: [{ type: 'text', text: 'Zusammenfassung' }] } }],
        }),
      ),
    )
    expect((await provider(false).generate(request)).text).toBe('Zusammenfassung')
  })

  it('streams the deltas and reads the token counts of the last chunk', async () => {
    const fetchMock = vi.fn(
      async (_url: string, init: RequestInit) =>
        // Pieces cut in the middle of an event, like the network does.
        new Response(
          streamOf([chunks.join('').slice(0, 50), chunks.join('').slice(50)], init.signal),
          {
            headers: { 'content-type': 'text/event-stream' },
          },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const pieces: string[] = []
    const response = await provider(true).stream!(request, { onText: (d) => pieces.push(d) })
    expect(pieces).toEqual(['Hal', 'lo'])
    expect(response).toEqual({
      text: 'Hallo',
      model: 'llama-x',
      inputTokens: 7,
      outputTokens: 2,
      refused: false,
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('http://models.internal/v1/chat/completions')
    expect(JSON.parse(init.body as string)).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
    })
  })

  it('asks for token counts only where the backend accepts it', async () => {
    const fetchMock = vi.fn(async () => new Response(streamOf(chunks)))
    vi.stubGlobal('fetch', fetchMock)
    await provider(false).stream!(request, { onText: () => {} })
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    )
    expect(body).not.toHaveProperty('stream_options')
  })

  it('maps a cancel to ai_cancelled and HTTP errors like generate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => new Response(streamOf(chunks, init.signal))),
    )
    const controller = new AbortController()
    const run = provider(true).stream!(request, {
      signal: controller.signal,
      onText: () => controller.abort(),
    })
    await expect(run).rejects.toMatchObject({ code: 'ai_cancelled' })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 429 })),
    )
    await expect(provider(true).stream!(request, { onText: () => {} })).rejects.toMatchObject({
      code: 'ai_rate_limited',
    })
  })
})

describe('Claude streaming (official SDK)', () => {
  const messageEvents = (stopReason: string) =>
    sse([
      {
        event: 'message_start',
        data: {
          type: 'message_start',
          message: {
            id: 'msg_1',
            type: 'message',
            role: 'assistant',
            model: 'claude-opus-5-5',
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 12, output_tokens: 1 },
          },
        },
      },
      {
        event: 'content_block_start',
        data: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      },
      {
        event: 'content_block_delta',
        data: {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: 'Guten' },
        },
      },
      {
        event: 'content_block_delta',
        data: {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: ' Tag' },
        },
      },
      { event: 'content_block_stop', data: { type: 'content_block_stop', index: 0 } },
      {
        event: 'message_delta',
        data: {
          type: 'message_delta',
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: 4 },
        },
      },
      { event: 'message_stop', data: { type: 'message_stop' } },
    ])

  function claude(stopReason = 'end_turn', model = 'claude-opus-5-5') {
    const requests: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = []
    const fetchMock = async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({
        url: String(url),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)),
      })
      return new Response(streamOf(messageEvents(stopReason), init?.signal), {
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    const provider = createAnthropicProvider({
      apiKey: 'test-key',
      model,
      fetch: fetchMock as typeof fetch,
    })
    return { provider, requests }
  }

  it('streams the text with the server-side fallback switched on', async () => {
    const { provider, requests } = claude()
    const pieces: string[] = []
    const response = await provider.stream!(request, { onText: (d) => pieces.push(d) })
    expect(pieces).toEqual(['Guten', ' Tag'])
    expect(response).toEqual({
      text: 'Guten Tag',
      model: 'claude-opus-5-5',
      inputTokens: 12,
      outputTokens: 4,
      refused: false,
    })
    expect(requests[0]!.body).toMatchObject({ stream: true, fallbacks: 'default' })
    expect(requests[0]!.headers.get('anthropic-beta')).toContain('server-side-fallback')
  })

  it('uses the plain stream for models without fallback', async () => {
    const { provider, requests } = claude('end_turn', 'claude-haiku-5-5')
    await provider.stream!(request, { onText: () => {} })
    expect(requests[0]!.body).not.toHaveProperty('fallbacks')
    expect(requests[0]!.headers.get('anthropic-beta')).toBeNull()
  })

  it('discards the text of a refusal', async () => {
    const { provider } = claude('refusal')
    const response = await provider.stream!(request, { onText: () => {} })
    expect(response).toMatchObject({ text: '', refused: true })
  })

  it('maps a cancel to ai_cancelled', async () => {
    const { provider } = claude()
    const controller = new AbortController()
    const run = provider.stream!(request, {
      signal: controller.signal,
      onText: () => controller.abort(),
    })
    await expect(run).rejects.toBeInstanceOf(AiProviderError)
    await expect(run).rejects.toMatchObject({ code: 'ai_cancelled' })
  })
})
