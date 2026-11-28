/**
 * Expected failures of the domain. Thrown by services, translated to HTTP by
 * `defineApiHandler`. `code` is stable and maps to an i18n key `errors.<code>`
 * on the client; never put user-facing text into the message.
 */
export class DomainError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: unknown

  constructor(code: string, status = 400, details?: unknown) {
    super(code)
    this.name = 'DomainError'
    this.code = code
    this.status = status
    this.details = details
  }
}

export const notFound = (code = 'not_found') => new DomainError(code, 404)
export const conflict = (code: string, details?: unknown) => new DomainError(code, 409, details)
export const invalid = (code: string, details?: unknown) => new DomainError(code, 400, details)
