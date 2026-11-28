/**
 * Demo embedding without a model: feature hashing of character trigrams.
 * Captures similar spelling (compounds, inflections, typos) – not meaning.
 * Deterministic and in-process, so development and tests need no service.
 */
export const MOCK_EMBEDDING_MODEL = 'mock-trigram-512'
export const MOCK_EMBEDDING_DIMENSIONS = 512

/** Frequent German function words; they would dominate the trigrams. */
const STOP_WORDS = new Set([
  'aber',
  'als',
  'auch',
  'auf',
  'aus',
  'bei',
  'bin',
  'bis',
  'das',
  'dass',
  'dem',
  'den',
  'der',
  'des',
  'die',
  'ein',
  'eine',
  'einem',
  'einen',
  'einer',
  'eines',
  'es',
  'für',
  'gibt',
  'hat',
  'ich',
  'ihr',
  'im',
  'in',
  'ist',
  'kann',
  'mit',
  'nach',
  'nicht',
  'noch',
  'oder',
  'sich',
  'sie',
  'sind',
  'so',
  'über',
  'um',
  'und',
  'unser',
  'unsere',
  'vom',
  'von',
  'vor',
  'was',
  'wie',
  'wir',
  'wird',
  'zu',
  'zum',
  'zur',
])

const FOLD: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

/** 32-bit FNV-1a. */
function hash(text: string): number {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

export function mockTokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
    .map((token) => token.replace(/[äöüß]/g, (char) => FOLD[char]!))
}

export function mockEmbedding(text: string): number[] {
  const vector = Array.from<number>({ length: MOCK_EMBEDDING_DIMENSIONS }).fill(0)
  for (const token of mockTokens(text)) {
    const padded = `#${token}#`
    for (let index = 0; index + 3 <= padded.length; index++) {
      const value = hash(padded.slice(index, index + 3))
      // The sign bit spreads collisions out instead of piling them up.
      vector[value % MOCK_EMBEDDING_DIMENSIONS]! += value & 0x80000000 ? -1 : 1
    }
  }
  const norm = Math.sqrt(vector.reduce((sum, entry) => sum + entry * entry, 0))
  return norm === 0 ? vector : vector.map((entry) => entry / norm)
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let index = 0; index < a.length; index++) {
    dot += a[index]! * b[index]!
    normA += a[index]! * a[index]!
    normB += b[index]! * b[index]!
  }
  return normA === 0 || normB === 0 ? 0 : dot / Math.sqrt(normA * normB)
}
