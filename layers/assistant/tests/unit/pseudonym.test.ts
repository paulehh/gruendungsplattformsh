import { describe, expect, it } from 'vitest'
import { createPseudonymizer } from '../../shared/pseudonym'

const people = [
  { name: 'Lena Hoffmann', email: 'team@nordstadt.example' },
  { name: 'Sophie Brandt' },
  { name: 'Al' }, // too short to replace on its own
]

describe('pseudonymization before external calls', () => {
  it('replaces known names, e-mail addresses and phone numbers consistently', () => {
    const p = createPseudonymizer(people)
    const text = p.pseudonymize(
      'Lena Hoffmann (lena.hoffmann@solarsense.example, +49 30 1234567) hat mit Sophie gesprochen. Lenas Rückruf kommt von 0171 2345678 oder lena.hoffmann@solarsense.example.',
    )
    expect(text).toBe(
      '[Person 1] ([E-Mail 1], [Telefon 1]) hat mit [Person 2] gesprochen. [Person 1]s Rückruf kommt von [Telefon 2] oder [E-Mail 1].',
    )
    expect(p.count).toBe(5)
  })

  it('maps placeholders back to the longest form seen', () => {
    const p = createPseudonymizer(people)
    p.pseudonymize('Sophie hat mit Lena Hoffmann gesprochen. Lena ist zufrieden.')
    expect(p.reidentify('[Person 2] und [Person 1] treffen sich. [Person 9] bleibt.')).toBe(
      'Lena Hoffmann und Sophie treffen sich. [Person 9] bleibt.',
    )
  })

  it('keeps words that only contain a name, dates, prices and postal codes', () => {
    const p = createPseudonymizer([...people, { name: 'Mark Koch' }])
    const text =
      'Lenaplan: Kochbuch am 2026-11-28 für 0,50 € in 01067 Dresden, Al hilft. Kochen kann jede:r.'
    expect(p.pseudonymize(text)).toBe(text)
    expect(p.count).toBe(0)
  })

  it('maps placeholders back while streaming, also when they are split', () => {
    const p = createPseudonymizer(people)
    p.pseudonymize('Lena Hoffmann und Sophie Brandt')
    const out: string[] = []
    const stream = p.stream((delta) => out.push(delta))
    for (const piece of [
      'Hallo [Pers',
      'on 1], ',
      'wie geht es [Person 2]',
      '? Siehe [1]',
      ' und [',
      '2].',
    ]) {
      stream.push(piece)
    }
    stream.flush()
    expect(out.join('')).toBe('Hallo Lena Hoffmann, wie geht es Sophie Brandt? Siehe [1] und [2].')
    // Nothing that is not a placeholder is held back for long.
    expect(out[0]).toBe('Hallo ')
  })

  it('does not hold back a bracket that never closes', () => {
    const p = createPseudonymizer(people)
    const out: string[] = []
    const stream = p.stream((delta) => out.push(delta))
    stream.push('Liste [ohne schließende Klammer und mit viel Text danach')
    expect(out.join('')).toBe('Liste [ohne schließende Klammer und mit viel Text danach')
    stream.flush()
  })
})
