/**
 * Suggests the deadline of a call from its text (ADR 0019): the earliest date
 * from `today` on that follows a word like „Frist“, „Einreichung“ or „bis
 * zum“. A rule, not the model – explainable, testable, the same with every
 * provider. The advisory team confirms or changes it when curating.
 */

const MONTHS: Record<string, number> = {
  januar: 1,
  jänner: 1,
  jan: 1,
  februar: 2,
  feb: 2,
  märz: 3,
  maerz: 3,
  mär: 3,
  april: 4,
  apr: 4,
  mai: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  dezember: 12,
  dez: 12,
}

const MONTH_NAMES = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join('|')

const DATE_PATTERNS: RegExp[] = [
  // 15.03.2027, 15. 3. 27
  /\b(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/g,
  // 15. März 2027, 15 März 2027, 15. Sept. 2027
  new RegExp(`\\b(\\d{1,2})\\.?\\s+(${MONTH_NAMES})\\.?\\s+(\\d{4})\\b`, 'gi'),
  // 2027-03-15
  /\b(\d{4})-(\d{2})-(\d{2})\b/g,
]

/** Words that announce a deadline somewhere shortly before the date. */
const KEYWORDS =
  /(frist|einreich|bewerbung|bewerben|antragsschluss|anträge|antrag|skizze|stichtag|deadline|einsendeschluss|teilnahmeschluss|anmeldeschluss|abgabe|endet|läuft\s+bis|bis\s+spätestens|bis\s+einschließlich|bis\s+zum|bis\s+am)/i
/** How far before the date a keyword may stand. */
const WINDOW = 120

const pad = (value: number) => String(value).padStart(2, '0')

function toDayKey(day: number, month: number, year: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year
  const date = new Date(Date.UTC(fullYear, month - 1, day))
  if (date.getUTCFullYear() !== fullYear || date.getUTCMonth() !== month - 1) return null
  if (date.getUTCDate() !== day) return null
  return `${fullYear}-${pad(month)}-${pad(day)}`
}

interface FoundDate {
  day: string
  index: number
}

function findDates(text: string): FoundDate[] {
  const found: FoundDate[] = []
  DATE_PATTERNS.forEach((pattern, kind) => {
    for (const match of text.matchAll(pattern)) {
      const [, a, b, c] = match as unknown as [string, string, string, string]
      const day =
        kind === 0
          ? toDayKey(Number(a), Number(b), Number(c))
          : kind === 1
            ? toDayKey(Number(a), MONTHS[b.toLowerCase()] ?? 0, Number(c))
            : toDayKey(Number(c), Number(b), Number(a))
      if (day) found.push({ day, index: match.index })
    }
  })
  return found
}

/** `YYYY-MM-DD` of the suggested deadline, or `null` when the text names none. */
export function suggestDeadline(text: string, today: string): string | null {
  const candidates = findDates(text).filter(({ day, index }) => {
    if (day < today) return false
    const before = text.slice(Math.max(0, index - WINDOW), index)
    // The keyword must be in the same sentence as the date.
    const sentence = before.split(/[.!?]\s+(?=[A-ZÄÖÜ])|\n/).pop() ?? before
    return KEYWORDS.test(sentence)
  })
  return candidates.map((candidate) => candidate.day).sort()[0] ?? null
}
