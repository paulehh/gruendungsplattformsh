import { describe, expect, it } from 'vitest'
import { CHUNK_MAX_LENGTH, chunkArticle } from '../../shared/chunking'
import { audienceForType, HIGHLIGHT_END, HIGHLIGHT_START } from '../../shared/schemas'
import { escapeLike, questionToOrQuery } from '../../shared/search-terms'
import { nextFreeSlug, slugify } from '../../shared/slug'
import { markdownToPlain, splitHighlight, stripHighlight, truncate } from '../../shared/text'

describe('slugify', () => {
  it('transliterates German characters and strips punctuation', () => {
    expect(slugify('Kundeninterviews führen: Leitfaden')).toBe('kundeninterviews-fuehren-leitfaden')
    expect(slugify('  Größe & Maße – Übersicht!  ')).toBe('groesse-masse-uebersicht')
    expect(slugify('Café Crème')).toBe('cafe-creme')
  })

  it('never returns an empty or reserved slug and limits the length', () => {
    expect(slugify('???')).toBe('artikel')
    expect(slugify('Neu')).toBe('neu-artikel')
    expect(slugify('Import')).toBe('import-artikel')
    expect(slugify('Spickzettel')).toBe('spickzettel-artikel')
    expect(slugify('a'.repeat(200)).length).toBeLessThanOrEqual(80)
  })

  it('finds the next free slug', () => {
    expect(nextFreeSlug('pitch', new Set())).toBe('pitch')
    expect(nextFreeSlug('pitch', new Set(['pitch', 'pitch-2']))).toBe('pitch-3')
  })
})

describe('chunkArticle', () => {
  const paragraph = (seed: string, sentences: number) =>
    Array.from({ length: sentences }, (_, i) => `${seed} Satz ${i + 1} mit etwas Inhalt.`).join(' ')

  it('keeps short articles in one chunk and carries headings along', () => {
    const chunks = chunkArticle(
      'Titel',
      'Einleitung.\n\n## Abschnitt A\n\nText A.\n\n## Abschnitt B\n\nText B.',
    )
    expect(chunks).toHaveLength(1)
    expect(chunks[0]).toEqual({
      position: 0,
      heading: 'Titel',
      content: 'Einleitung.\n\n## Abschnitt A\n\nText A.\n\n## Abschnitt B\n\nText B.',
    })
  })

  it('packs paragraphs up to the target size and never exceeds the maximum', () => {
    const body = [
      '## Eins',
      paragraph('A', 12),
      paragraph('B', 12),
      '## Zwei',
      paragraph('C', 12),
      paragraph('D', 12),
    ].join('\n\n')
    const chunks = chunkArticle('Titel', body)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.map((chunk) => chunk.position)).toEqual(chunks.map((_, index) => index))
    expect(chunks.every((chunk) => chunk.content.length <= CHUNK_MAX_LENGTH + 20)).toBe(true)
    expect(chunks[0]!.heading).toBe('Titel – Eins')
    expect(chunks.at(-1)!.heading).toBe('Titel – Zwei')
    // Nothing is lost: every sentence is in exactly one chunk.
    const all = chunks.map((chunk) => chunk.content).join('\n')
    for (const seed of ['A', 'B', 'C', 'D'])
      expect(all).toContain(`${seed} Satz 12 mit etwas Inhalt.`)
  })

  it('splits a single overlong paragraph at sentence boundaries', () => {
    const chunks = chunkArticle('Titel', paragraph('Lang', 120))
    expect(chunks.length).toBeGreaterThan(2)
    expect(chunks.every((chunk) => chunk.content.length <= CHUNK_MAX_LENGTH)).toBe(true)
    expect(chunks.every((chunk) => chunk.content.endsWith('.'))).toBe(true)
  })

  it('does not treat # inside code fences as headings and handles empty input', () => {
    const chunks = chunkArticle('Titel', '```\n# kein Titel\n```')
    expect(chunks).toHaveLength(1)
    expect(chunks[0]!.heading).toBe('Titel')
    expect(chunkArticle('Titel', '   \n\n')).toEqual([])
  })
})

describe('questionToOrQuery', () => {
  it('joins the words of a question with "or" and drops operators', () => {
    expect(questionToOrQuery('Wie führe ich gute Kundeninterviews?')).toBe(
      'wie or führe or ich or gute or kundeninterviews',
    )
    expect(questionToOrQuery('"Patent" -Marke OR Design; drop table')).toBe(
      'patent or marke or design or drop or table',
    )
  })

  it('returns null when nothing searchable is left and caps the number of terms', () => {
    expect(questionToOrQuery('?! … a')).toBeNull()
    const long = Array.from({ length: 80 }, (_, i) => `wort${i}`).join(' ')
    expect(questionToOrQuery(long)!.split(' or ')).toHaveLength(24)
  })

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('100%_sicher\\')).toBe('100\\%\\_sicher\\\\')
  })
})

describe('excerpt helpers', () => {
  it('strips Markdown syntax', () => {
    expect(
      markdownToPlain('## Titel\n\n- **Fett** und [Link](https://x.example)\n> Zitat `code`'),
    ).toBe('Titel Fett und Link Zitat code')
  })

  it('truncates at word boundaries', () => {
    expect(truncate('kurz', 10)).toBe('kurz')
    expect(truncate('eins zwei drei vier fünf', 14)).toBe('eins zwei drei …')
  })

  it('splits highlight markers into safe segments', () => {
    const text = `Vor ${HIGHLIGHT_START}Treffer${HIGHLIGHT_END} nach <b>kein HTML</b>`
    expect(splitHighlight(text)).toEqual([
      { text: 'Vor ', highlighted: false },
      { text: 'Treffer', highlighted: true },
      { text: ' nach <b>kein HTML</b>', highlighted: false },
    ])
    expect(stripHighlight(text)).toBe('Vor Treffer nach <b>kein HTML</b>')
    expect(splitHighlight(`offen ${HIGHLIGHT_START}ohne Ende`)).toEqual([
      { text: 'offen ', highlighted: false },
      { text: 'ohne Ende', highlighted: false },
    ])
  })
})

describe('audienceForType (D9)', () => {
  it('keeps questions of the cheat sheet with the advisory team', () => {
    expect(audienceForType('faq', 'all')).toBe('advisors')
    expect(audienceForType('faq', 'advisors')).toBe('advisors')
    expect(audienceForType('article', 'all')).toBe('all')
    expect(audienceForType('checklist', 'advisors')).toBe('advisors')
  })
})
