/**
 * Money and rates as integers: amounts in euro cents, percentages in basis
 * points (1 % = 100 bp). Pure functions, used by the browser (live
 * calculation), the server (validation, export) and the tests – so every
 * place computes the same cents.
 */

/** Largest amount of a single value (10 billion euros) – keeps every sum below 2^53. */
export const MAX_CENTS = 1_000_000_000_000
export const BP_PER_PERCENT = 100
export const BP_FULL = 10_000

/**
 * Rounds `numerator / denominator` to a whole number, halves away from zero
 * (kaufmännisch). Exact for integers below 2^53.
 */
export function roundDiv(numerator: number, denominator: number): number {
  if (denominator === 0) throw new RangeError('Division by zero')
  const negative = numerator < 0 !== denominator < 0
  const n = Math.abs(numerator)
  const d = Math.abs(denominator)
  const quotient = Math.floor((2 * n + d) / (2 * d))
  return negative ? -quotient : quotient
}

/** Rounds a computed (floating point) amount to whole cents, halves away from zero. */
export function roundCents(value: number): number {
  const rounded = Math.sign(value) * Math.round(Math.abs(value))
  return rounded === 0 ? 0 : rounded
}

/** Keeps a computed amount inside ±MAX_CENTS. */
export function clampCents(value: number): number {
  return Math.max(-MAX_CENTS, Math.min(MAX_CENTS, value))
}

/** Applies a rate in basis points: 10 000 ct × 8 000 bp → 8 000 ct. */
export function applyBp(cents: number, bp: number): number {
  return roundDiv(cents * bp, BP_FULL)
}

const SPACES = /[\s\u00a0\u202f]/g
const GROUPED = /^\d{1,3}(\.\d{3})+$/
const PLAIN = /^\d+(\.\d{1,2})?$/

/**
 * Parses a euro amount as people type it in a German form – "1.250,50",
 * "1250,5", "1250", "1250.50", "–300 €" – into cents. Returns `null` for
 * anything else, including more than two decimal places.
 */
export function parseEuro(input: string): number | null {
  let text = input.replace(SPACES, '').replace(/€$/, '').replace(/^€/, '')
  let negative = false
  if (/^[-−–]/.test(text)) {
    negative = true
    text = text.slice(1)
  }
  if (!text) return null
  let normalized: string
  if (text.includes(',')) {
    const [whole, fraction, ...rest] = text.split(',')
    if (rest.length || fraction === undefined || !/^\d{0,2}$/.test(fraction)) return null
    if (whole !== '' && !/^\d+$/.test(whole!) && !GROUPED.test(whole!)) return null
    normalized = `${(whole || '0').replace(/\./g, '')}.${fraction || '0'}`
  } else if (GROUPED.test(text)) {
    normalized = text.replace(/\./g, '')
  } else if (PLAIN.test(text)) {
    normalized = text
  } else {
    return null
  }
  const [whole, fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null
  return negative && cents !== 0 ? -cents : cents
}

/** Cents → value for an input field: 125050 → "1250,50", 0 → "0". */
export function centsToInput(cents: number): string {
  const negative = cents < 0
  const abs = Math.abs(cents)
  const whole = Math.floor(abs / 100)
  const fraction = abs % 100
  const text = fraction === 0 ? String(whole) : `${whole},${String(fraction).padStart(2, '0')}`
  return negative ? `-${text}` : text
}

/**
 * Parses a percentage ("35", "35,5", "-2") into basis points; at most two
 * decimal places. Returns `null` for anything else.
 */
export function parsePercent(input: string): number | null {
  const text = input.replace(SPACES, '').replace(/%$/, '').replace(/^[−–]/, '-')
  if (!/^-?\d+([.,]\d{1,2})?$/.test(text)) return null
  const value = Math.round(Number(text.replace(',', '.')) * BP_PER_PERCENT)
  return Number.isSafeInteger(value) ? value : null
}

/** Basis points → value for an input field: 3550 → "35,5". */
export function bpToInput(bp: number): string {
  return String(bp / BP_PER_PERCENT).replace('.', ',')
}
