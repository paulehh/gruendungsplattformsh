/**
 * Turns a natural-language question into the argument for
 * `websearch_to_tsquery('german', $1)` with OR semantics.
 *
 * Only letters and digits survive, so none of the websearch operators
 * (quotes, minus) can be injected; the result is always passed as a bound
 * parameter. PostgreSQL removes German stop words and stems the rest.
 */
export const MAX_QUESTION_TERMS = 24

export function questionToOrQuery(question: string, maxTerms = MAX_QUESTION_TERMS): string | null {
  const seen = new Set<string>()
  for (const token of question.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    // "or" is the operator itself and would produce an empty operand.
    if (token.length < 2 || token === 'or') continue
    seen.add(token)
    if (seen.size >= maxTerms) break
  }
  return seen.size > 0 ? [...seen].join(' or ') : null
}

/** Escapes `%`, `_` and `\` for use inside a LIKE pattern. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}
