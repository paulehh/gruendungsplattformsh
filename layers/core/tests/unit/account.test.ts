import { describe, expect, it } from 'vitest'
import { apiErrorCode } from '../../shared/api-error'
import { buildPasswordResetMail } from '../../server/services/auth-mail'
import { accountUpdateSchema, passwordSchema } from '../../shared/schemas'

describe('password reset mail', () => {
  it('greets the person, contains the link and says how long it is valid', () => {
    const mail = buildPasswordResetMail({
      to: 'lena@example.org',
      name: 'Lena Hoffmann',
      link: 'https://gruendung.example/api/auth/reset-password/abc?callbackURL=%2Fpasswort-neu',
      locale: 'de',
    })
    expect(mail.to).toBe('lena@example.org')
    expect(mail.subject).toBe('Neues Passwort für die Gründungsplattform')
    expect(mail.text).toContain('Hallo Lena Hoffmann,')
    expect(mail.text).toContain(
      'https://gruendung.example/api/auth/reset-password/abc?callbackURL=%2Fpasswort-neu',
    )
    expect(mail.text).toContain('eine Stunde gültig')
    expect(mail.text).not.toMatch(/\{\w+\}/)
  })

  it('is written in the language of the recipient (M7)', () => {
    const mail = buildPasswordResetMail({
      to: 'lena@example.org',
      name: 'Lena Hoffmann',
      link: 'https://gruendung.example/reset',
      locale: 'en',
    })
    expect(mail.text).toContain('Hello Lena Hoffmann,')
    expect(mail.text).not.toContain('Hallo')
    expect(mail.text).not.toMatch(/\{\w+\}/)
  })
})

describe('apiErrorCode', () => {
  it('prefers the code of our own API', () => {
    expect(apiErrorCode({ statusCode: 409, data: { data: { code: 'last_admin' } } })).toBe(
      'last_admin',
    )
  })
  it('turns Better Auth codes into auth_<code>', () => {
    expect(
      apiErrorCode({ statusCode: 400, data: { code: 'INVALID_PASSWORD', message: 'x' } }),
    ).toBe('auth_invalid_password')
  })
  it('answers rate_limited for 429 and ignores codes that are not UPPER_SNAKE', () => {
    expect(apiErrorCode({ statusCode: 429, data: { code: 'TOO_MANY' } })).toBe('rate_limited')
    expect(apiErrorCode({ statusCode: 400, data: { code: '<script>' } })).toBe('unknown')
    expect(apiErrorCode({ statusCode: 401 })).toBe('unauthenticated')
  })
})

describe('account schemas', () => {
  it('trims names and rejects empty ones', () => {
    expect(accountUpdateSchema.parse({ name: '  Lena  ' }).name).toBe('Lena')
    expect(accountUpdateSchema.safeParse({ name: '   ' }).success).toBe(false)
    expect(accountUpdateSchema.safeParse({ name: 'x'.repeat(121) }).success).toBe(false)
  })
  it('requires 10 to 128 characters for passwords', () => {
    expect(passwordSchema.safeParse('123456789').success).toBe(false)
    expect(passwordSchema.safeParse('1234567890').success).toBe(true)
    expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false)
  })
})
