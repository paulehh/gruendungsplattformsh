import type { Locale } from '#layers/core/shared/locale'
import type { AiProvider, AiRequest, AiResponse, AiStreamOptions } from './types'
import { AiProviderError } from './types'

const MODEL = 'mock-1'

/** The demo model's own phrases, in both languages of the interface (M7). */
const PHRASES = {
  de: {
    suggestionTitle: (article: string, level: number) =>
      `Mit „${article}“ die Stufe ${level} vorbereiten`,
    suggestionText: (team: string, next: string) =>
      `Arbeite den Artikel durch und halte fest, was bei ${team} für „${next}“ noch fehlt. Besprich die offenen Punkte im nächsten Beratungsgespräch.`,
    noSource:
      'Dazu habe ich in der Wissensdatenbank keine passende Quelle gefunden. Formuliere die Frage gern anders – oder wende dich an dein Beratungsteam.',
    found: 'In der Wissensdatenbank finde ich dazu Folgendes:',
    facts: 'Bezogen auf dein Vorhaben:',
    chatNote: '_Antwort des Demo-Modells – es fasst nur die gefundenen Quellen zusammen._',
    unknown: 'Das Demo-Modell kann diese Anfrage nicht beantworten.',
    readinessCount: (n: number) => `Für ${n} Dimensionen liegt ein Reifegrad vor.`,
    noReadiness: 'Zum Reifegrad liegen keine freigegebenen Daten vor.',
    missing: (title: string) => `- Was fehlt noch für die nächste Stufe (${title})?`,
    taskQuestion: (text: string) => `- Wie steht es um „${text}“?`,
    openRequest: (text: string) => `- Offene Anfrage besprechen: ${text}`,
    status: '## Stand des Vorhabens',
    open: '## Offene Punkte',
    noOpen: 'Es liegen keine offenen Punkte vor.',
    ideas: '## Vorschläge für das Gespräch',
    noIdeas: '- Frag nach den nächsten Schritten des Teams.',
    briefingNote: '_Briefing des Demo-Modells – es ordnet nur die freigegebenen Daten._',
  },
  en: {
    suggestionTitle: (article: string, level: number) => `Prepare level ${level} with “${article}”`,
    suggestionText: (team: string, next: string) =>
      `Work through the article and note what ${team} still needs for “${next}”. Discuss the open points in the next advisory meeting.`,
    noSource:
      "I couldn't find a matching source in the knowledge base. Try rephrasing your question – or get in touch with your advisory team.",
    found: 'Here is what I found in the knowledge base:',
    facts: 'With regard to your project:',
    chatNote: '_Answer of the demo model – it only summarises the sources it found._',
    unknown: "The demo model can't answer this request.",
    readinessCount: (n: number) => `A readiness level is available for ${n} dimensions.`,
    noReadiness: 'No shared readiness data is available.',
    missing: (title: string) => `- What is still missing for the next level (${title})?`,
    taskQuestion: (text: string) => `- How is “${text}” going?`,
    openRequest: (text: string) => `- Discuss the open request: ${text}`,
    status: '## Where the project stands',
    open: '## Open points',
    noOpen: 'There are no open points.',
    ideas: '## Suggestions for the meeting',
    noIdeas: "- Ask about the team's next steps.",
    briefingNote: '_Briefing of the demo model – it only arranges the shared data._',
  },
} satisfies Record<Locale, unknown>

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
  const say = PHRASES[request.locale ?? 'de'] ?? PHRASES.de
  if (hint?.kind === 'suggestions') {
    return JSON.stringify({
      suggestions: hint.items
        .filter((item) => item.articles.length > 0)
        .map((item) => ({
          dimensionKey: item.dimensionKey,
          title: say.suggestionTitle(item.articles[0]!.title, item.nextLevel),
          description: say.suggestionText(item.teamName, item.nextTitle),
          sourceIds: item.articles.slice(0, 2).map((article) => article.index),
        })),
    })
  }
  if (hint?.kind === 'chat') {
    if (hint.sources.length === 0) return say.noSource
    const lines = hint.sources
      .slice(0, 3)
      .map(
        (source, index) =>
          `- **${source.title}** [${index + 1}]: ${firstSentences(source.excerpt, 2)}`,
      )
    const facts = hint.teamFacts.length ? `\n\n${say.facts} ${hint.teamFacts[0]}` : ''
    return `${say.found}\n\n${lines.join('\n')}${facts}\n\n${say.chatNote}`
  }
  if (hint?.kind === 'briefing') return briefing(hint.items, say)
  if (hint?.kind === 'summary') {
    const text = firstSentences(hint.text, 2)
    return text || hint.title
  }
  return say.unknown
}

/** Orders the released data under the headings of the briefing prompt. */
function briefing(
  items: Array<{ section: string; title: string; text: string }>,
  say: (typeof PHRASES)[Locale],
): string {
  const of = (section: string) => items.filter((item) => item.section === section)
  const line = (item: { title: string; text: string }) => `- ${item.title}: ${item.text}`
  const readiness = of('readiness')
  const open = [...of('tasks'), ...of('ip'), ...of('advisory')]
  const status = [
    ...of('profile').map((item) => item.text),
    readiness.length ? say.readinessCount(readiness.length) : say.noReadiness,
  ]
  const ideas = [
    // The context stays German like the prompts (M7); "fehlt" marks a missing next level.
    ...readiness
      .filter((item) => item.text.includes('fehlt'))
      .slice(0, 2)
      .map((item) => say.missing(item.title)),
    ...of('tasks')
      .slice(0, 2)
      .map((item) => say.taskQuestion(item.text)),
    ...of('advisory')
      .filter((item) => item.title.startsWith('Gesprächsanfrage'))
      .slice(0, 1)
      .map((item) => say.openRequest(item.text)),
  ]
  return [
    say.status,
    status.join(' '),
    say.open,
    open.length ? open.map(line).join('\n') : say.noOpen,
    say.ideas,
    ideas.length ? ideas.join('\n') : say.noIdeas,
    say.briefingNote,
  ].join('\n\n')
}
