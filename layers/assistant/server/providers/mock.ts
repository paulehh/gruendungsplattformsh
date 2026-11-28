import type { AiProvider, AiRequest, AiResponse, AiStreamOptions } from './types'
import { AiProviderError } from './types'

const MODEL = 'mock-1'

function firstSentences(text: string, count: number): string {
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .match(/[^.!?]+[.!?]+/g) ?? [text.trim()]
  return sentences.slice(0, count).join(' ').trim()
}

/**
 * Deterministic stand-in for a language model: answers from the structured
 * context only. Runs in-process, so no data leaves the application.
 * `delayMs` is the pause between streamed words (0 in tests).
 */
export function createMockProvider(options: { delayMs?: number } = {}): AiProvider {
  const delayMs = options.delayMs ?? 0
  const respond = (request: AiRequest): AiResponse => {
    const text = answer(request)
    const inputLength =
      request.system.length +
      request.messages.reduce((sum, message) => sum + message.content.length, 0)
    return {
      text,
      model: MODEL,
      inputTokens: Math.ceil(inputLength / 4),
      outputTokens: Math.ceil(text.length / 4),
      refused: false,
    }
  }
  return {
    info: { id: 'mock', model: MODEL, external: false, configured: true },
    async generate(request: AiRequest): Promise<AiResponse> {
      return respond(request)
    },
    async stream(request: AiRequest, { onText, signal }: AiStreamOptions): Promise<AiResponse> {
      const response = respond(request)
      for (const piece of response.text.match(/\S+\s*|\s+/g) ?? []) {
        if (signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
        onText(piece)
        if (delayMs > 0) await pause(delayMs, signal)
      }
      if (signal?.aborted) throw new AiProviderError('ai_cancelled', 'aborted')
      return response
    },
  }
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms)
    signal?.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      signal?.removeEventListener('abort', done)
      resolve()
    }
  })
}

function answer(request: AiRequest): string {
  const hint = request.hint
  if (hint?.kind === 'suggestions') {
    return JSON.stringify({
      suggestions: hint.items
        .filter((item) => item.articles.length > 0)
        .map((item) => ({
          dimensionKey: item.dimensionKey,
          title: `Mit „${item.articles[0]!.title}“ die Stufe ${item.nextLevel} vorbereiten`,
          description: `Arbeiten Sie den Artikel durch und halten Sie fest, was bei ${item.teamName} für „${item.nextTitle}“ noch fehlt. Besprechen Sie die offenen Punkte im nächsten Beratungsgespräch.`,
          sourceIds: item.articles.slice(0, 2).map((article) => article.index),
        })),
    })
  }
  if (hint?.kind === 'chat') {
    if (hint.sources.length === 0) {
      return 'Dazu habe ich in der Wissensdatenbank keine passende Quelle gefunden. Formulieren Sie die Frage gern anders – oder wenden Sie sich an Ihr Beratungsteam.'
    }
    const lines = hint.sources
      .slice(0, 3)
      .map(
        (source, index) =>
          `- **${source.title}** [${index + 1}]: ${firstSentences(source.excerpt, 2)}`,
      )
    const facts = hint.teamFacts.length ? `\n\nBezogen auf Ihr Vorhaben: ${hint.teamFacts[0]}` : ''
    return `In der Wissensdatenbank finde ich dazu Folgendes:\n\n${lines.join('\n')}${facts}\n\n_Antwort des Demo-Modells – es fasst nur die gefundenen Quellen zusammen._`
  }
  if (hint?.kind === 'briefing') return briefing(hint.items)
  if (hint?.kind === 'summary') {
    const text = firstSentences(hint.text, 2)
    return text || hint.title
  }
  return 'Das Demo-Modell kann diese Anfrage nicht beantworten.'
}

/** Orders the released data under the headings of the briefing prompt. */
function briefing(items: Array<{ section: string; title: string; text: string }>): string {
  const of = (section: string) => items.filter((item) => item.section === section)
  const line = (item: { title: string; text: string }) => `- ${item.title}: ${item.text}`
  const readiness = of('readiness')
  const open = [...of('tasks'), ...of('ip'), ...of('advisory')]
  const status = [
    ...of('profile').map((item) => item.text),
    readiness.length
      ? `Für ${readiness.length} Dimensionen liegt ein Reifegrad vor.`
      : 'Zum Reifegrad liegen keine freigegebenen Daten vor.',
  ]
  const ideas = [
    ...readiness
      .filter((item) => item.text.includes('fehlt'))
      .slice(0, 2)
      .map((item) => `- Was fehlt noch für die nächste Stufe (${item.title})?`),
    ...of('tasks')
      .slice(0, 2)
      .map((item) => `- Wie steht es um „${item.text}“?`),
    ...of('advisory')
      .filter((item) => item.title.startsWith('Gesprächsanfrage'))
      .slice(0, 1)
      .map((item) => `- Offene Anfrage besprechen: ${item.text}`),
  ]
  return [
    '## Stand des Vorhabens',
    status.join(' '),
    '## Offene Punkte',
    open.length ? open.map(line).join('\n') : 'Es liegen keine offenen Punkte vor.',
    '## Vorschläge für das Gespräch',
    ideas.length ? ideas.join('\n') : '- Fragen Sie nach den nächsten Schritten des Teams.',
    '_Briefing des Demo-Modells – es ordnet nur die freigegebenen Daten._',
  ].join('\n\n')
}
