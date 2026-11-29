import { describe, expect, it } from 'vitest'
import { organizationCreateSchema, SLUG_PATTERN, slugify } from '../../shared/schemas'

describe('slugify', () => {
  it('turns names into short machine names', () => {
    expect(slugify('Gründungszentrum Süd')).toBe('gruendungszentrum-sued')
    expect(slugify('  Startup Service – Straße 1  ')).toBe('startup-service-strasse-1')
    expect(slugify('École & Café')).toBe('ecole-cafe')
    expect(slugify('x'.repeat(60))).toHaveLength(48)
    expect(slugify('a'.repeat(47) + ' b')).toBe('a'.repeat(47))
  })

  it('only accepts lower case, digits and single hyphens', () => {
    expect(SLUG_PATTERN.test('nordstadt-2')).toBe(true)
    for (const bad of ['Nord', 'nord--stadt', '-nord', 'nord-', 'nörd']) {
      expect(SLUG_PATTERN.test(bad)).toBe(false)
    }
    expect(
      organizationCreateSchema.safeParse({ name: 'Nord', slug: 'nord', adminEmail: ' A@B.DE ' })
        .data?.adminEmail,
    ).toBe('a@b.de')
  })
})
