import { describe, expect, it } from 'vitest'
import { isLocale, localized, negotiateLocale } from '../../shared/locale'

describe('negotiateLocale', () => {
  it('takes the best supported language of an Accept-Language header', () => {
    expect(negotiateLocale('en-US,en;q=0.9,de;q=0.8')).toBe('en')
    expect(negotiateLocale('fr-FR,fr;q=0.9,de;q=0.8,en;q=0.7')).toBe('de')
    expect(negotiateLocale('de;q=0.5, en-GB;q=0.9')).toBe('en')
    expect(negotiateLocale('EN')).toBe('en')
  })

  it('falls back to German for unknown, empty or refused languages', () => {
    expect(negotiateLocale('fr,es')).toBe('de')
    expect(negotiateLocale('')).toBe('de')
    expect(negotiateLocale(undefined)).toBe('de')
    expect(negotiateLocale('en;q=0, fr')).toBe('de')
  })

  it('reads navigator.languages in their order', () => {
    expect(negotiateLocale(['fr-FR', 'en-GB', 'de'])).toBe('en')
    expect(negotiateLocale([])).toBe('de')
  })
})

describe('localized', () => {
  const texts = localized({ de: { hi: 'Hallo' }, en: { hi: 'Hello' } })
  it('picks the texts of a language, German for anything else', () => {
    expect(texts('en').hi).toBe('Hello')
    expect(texts('de').hi).toBe('Hallo')
    expect(texts(null).hi).toBe('Hallo')
    expect(isLocale('fr')).toBe(false)
  })
})
