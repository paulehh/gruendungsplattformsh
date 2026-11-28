/**
 * Pseudonymization before external AI calls (H10). Pure logic, no I/O.
 *
 * Names of the organization's people, e-mail addresses and phone numbers are
 * replaced by placeholders (`[Person 1]`, `[E-Mail 1]`, `[Telefon 1]`) before
 * a text leaves the platform. The mapping exists only in memory for one
 * request; answers are mapped back locally, also while they stream in.
 */

export interface KnownPerson {
  name: string
  email?: string | null
}

export type PseudonymKind = 'Person' | 'E-Mail' | 'Telefon'

/** Name parts shorter than this are not replaced on their own (too many false hits). */
const MIN_PART = 3
/** Longest placeholder, e.g. `[Telefon 123]` – held back while streaming until complete. */
const MAX_PLACEHOLDER = 16

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu
// German and international numbers: +49 … or a leading 0, at least 7 digits.
const PHONE = /(?<![\p{L}\p{N}])(?:\+\d{2,3}|0)(?:[ /()-]?\d){6,}(?![\p{L}\p{N}])/gu
const PLACEHOLDER = /\[(Person|E-Mail|Telefon) (\d+)\]/g

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export interface Pseudonymizer {
  /** Replaces personal data with placeholders; the same value always gets the same one. */
  pseudonymize(text: string): string
  /** Maps placeholders back to the original values (unknown ones stay). */
  reidentify(text: string): string
  /**
   * Streaming variant of `reidentify`: holds back a placeholder that is not
   * complete yet, so `[Pers` + `on 1]` still becomes the name.
   */
  stream(onText: (delta: string) => void): { push(delta: string): void; flush(): void }
  /** How many distinct values were replaced so far. */
  readonly count: number
}

export function createPseudonymizer(people: readonly KnownPerson[]): Pseudonymizer {
  // Each person: full name and its parts map to one placeholder number.
  const forms = new Map<string, number>()
  const names: string[] = []
  for (const person of people) {
    const name = person.name.trim().replace(/\s+/g, ' ')
    if (name.length < MIN_PART || names.includes(name)) continue
    const index = names.push(name)
    const parts = name.split(' ').filter((part) => part.length >= MIN_PART)
    for (const form of [name, ...parts]) if (!forms.has(form)) forms.set(form, index)
  }
  // Whole words only – plus the German genitive („Lenas Plan“ → „[Person 1]s Plan“).
  const namePattern = forms.size
    ? new RegExp(
        `(?<![\\p{L}\\p{N}])(?:${[...forms.keys()]
          .sort((a, b) => b.length - a.length)
          .map(escape)
          .join('|')})(?=s?(?![\\p{L}\\p{N}]))`,
        'gu',
      )
    : null

  /** placeholder → original (the longest form seen for a person) */
  const originals = new Map<string, string>()
  const assigned = new Map<string, string>() // value → placeholder (e-mail, phone)
  const counters: Record<PseudonymKind, number> = { Person: 0, 'E-Mail': 0, Telefon: 0 }
  const personNumbers = new Map<number, number>() // person index → placeholder number

  function placeholderFor(kind: Exclude<PseudonymKind, 'Person'>, value: string): string {
    let placeholder = assigned.get(value)
    if (!placeholder) {
      placeholder = `[${kind} ${++counters[kind]}]`
      assigned.set(value, placeholder)
      originals.set(placeholder, value)
    }
    return placeholder
  }

  function personFor(form: string): string {
    const index = forms.get(form)!
    let number = personNumbers.get(index)
    if (!number) {
      number = ++counters.Person
      personNumbers.set(index, number)
    }
    const placeholder = `[Person ${number}]`
    const known = originals.get(placeholder)
    if (!known || form.length > known.length) originals.set(placeholder, form)
    return placeholder
  }

  function reidentify(text: string): string {
    return text.replace(PLACEHOLDER, (match) => originals.get(match) ?? match)
  }

  return {
    pseudonymize(text) {
      let result = text.replace(EMAIL, (value) => placeholderFor('E-Mail', value))
      result = result.replace(PHONE, (value) => placeholderFor('Telefon', value))
      if (namePattern) result = result.replace(namePattern, (form) => personFor(form))
      return result
    },
    reidentify,
    stream(onText) {
      let held = ''
      return {
        push(delta) {
          held += delta
          const open = held.lastIndexOf('[')
          const pending =
            open !== -1 && !held.includes(']', open) && held.length - open < MAX_PLACEHOLDER
          const ready = pending ? held.slice(0, open) : held
          held = pending ? held.slice(open) : ''
          if (ready) onText(reidentify(ready))
        },
        flush() {
          if (held) onText(reidentify(held))
          held = ''
        },
      }
    },
    get count() {
      return originals.size
    },
  }
}

/** Added to the system prompt when placeholders were used. */
export const PSEUDONYM_NOTE =
  '\n\nPlatzhalter wie [Person 1], [E-Mail 1] oder [Telefon 1] stehen für echte Angaben, die nicht übermittelt werden. Übernimm sie unverändert, wenn du dich auf sie beziehst.'
