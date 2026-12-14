import { describe, expect, it } from 'vitest'
import { DomainError } from '../../../core/shared/errors'
import { buildInvitationMail } from '../../server/services/invitation-mail'
import { validatePrimaryColor } from '../../server/services/branding'
import { detectImageType, LOGO_MAX_BYTES } from '../../shared/images'
import { INVITATION_VALID_DAYS, invitationExpiry, invitationState } from '../../shared/invitations'
import {
  brandingUpdateSchema,
  invitationCreateSchema,
  memberUpdateSchema,
} from '../../shared/schemas'

const bytes = (...values: number[]) => new Uint8Array(values)

describe('logo type detection (magic bytes)', () => {
  it('recognizes PNG, JPEG and WebP by content', () => {
    expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe(
      'image/png',
    )
    expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe('image/jpeg')
    expect(
      detectImageType(
        bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50),
      ),
    ).toBe('image/webp')
  })

  it('rejects SVG, GIF, HTML and other content regardless of what the client claims', () => {
    const text = (value: string) => new TextEncoder().encode(value)
    expect(
      detectImageType(
        text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      ),
    ).toBeNull()
    expect(detectImageType(text('GIF89a'))).toBeNull()
    expect(detectImageType(text('<!doctype html><html></html>'))).toBeNull()
    // RIFF container that is not WebP (e.g. WAV)
    expect(
      detectImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)),
    ).toBeNull()
  })

  it('handles empty and truncated files', () => {
    expect(detectImageType(bytes())).toBeNull()
    expect(detectImageType(bytes(0x89, 0x50))).toBeNull()
    expect(detectImageType(bytes(0x52, 0x49, 0x46, 0x46))).toBeNull()
  })

  it('limits logos to 512 KB', () => {
    expect(LOGO_MAX_BYTES).toBe(524_288)
  })
})

describe('invitation state', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  const future = new Date('2026-12-05T12:00:00Z')
  const past = new Date('2026-11-30T12:00:00Z')

  it('is pending while unused and not expired', () => {
    expect(invitationState({ acceptedAt: null, revokedAt: null, expiresAt: future }, now)).toBe(
      'pending',
    )
  })

  it('expires exactly at the expiry time', () => {
    expect(invitationState({ acceptedAt: null, revokedAt: null, expiresAt: past }, now)).toBe(
      'expired',
    )
    expect(invitationState({ acceptedAt: null, revokedAt: null, expiresAt: now }, now)).toBe(
      'expired',
    )
  })

  it('treats accepted and revoked as final, whatever the expiry says', () => {
    expect(invitationState({ acceptedAt: past, revokedAt: null, expiresAt: future }, now)).toBe(
      'accepted',
    )
    expect(invitationState({ acceptedAt: null, revokedAt: past, expiresAt: future }, now)).toBe(
      'revoked',
    )
    expect(invitationState({ acceptedAt: past, revokedAt: past, expiresAt: past }, now)).toBe(
      'accepted',
    )
  })

  it('is valid for seven days', () => {
    expect(INVITATION_VALID_DAYS).toBe(7)
    expect(invitationExpiry(now).toISOString()).toBe('2026-12-08T12:00:00.000Z')
  })
})

describe('schemas', () => {
  it('normalizes invitation e-mail addresses and defaults the team', () => {
    const parsed = invitationCreateSchema.parse({
      email: '  Neu.Person@Example.ORG ',
      role: 'advisor',
    })
    expect(parsed).toEqual({ email: 'neu.person@example.org', role: 'advisor', teamId: null })
  })

  it('rejects invalid e-mail addresses, roles and team ids', () => {
    expect(
      invitationCreateSchema.safeParse({ email: 'kein-at-zeichen', role: 'founder' }).success,
    ).toBe(false)
    expect(
      invitationCreateSchema.safeParse({ email: 'a@b.example', role: 'superadmin' }).success,
    ).toBe(false)
    expect(
      invitationCreateSchema.safeParse({ email: 'a@b.example', role: 'founder', teamId: 'nope' })
        .success,
    ).toBe(false)
  })

  it('requires at least role or status for a member update', () => {
    expect(memberUpdateSchema.safeParse({}).success).toBe(false)
    expect(memberUpdateSchema.safeParse({ role: 'advisor' }).success).toBe(true)
    expect(memberUpdateSchema.safeParse({ status: 'deactivated' }).success).toBe(true)
    expect(memberUpdateSchema.safeParse({ status: 'deleted' }).success).toBe(false)
  })

  it('limits the size of legal texts', () => {
    const base = { primaryColor: null, imprint: '', privacyPolicy: '' }
    expect(brandingUpdateSchema.safeParse(base).success).toBe(true)
    expect(brandingUpdateSchema.safeParse({ ...base, imprint: 'x'.repeat(20_001) }).success).toBe(
      false,
    )
  })
})

describe('primary color validation', () => {
  it('accepts null/empty as "platform default" and normalizes case', () => {
    expect(validatePrimaryColor(null)).toBeNull()
    expect(validatePrimaryColor('  ')).toBeNull()
    expect(validatePrimaryColor('#0B6B5C')).toBe('#0b6b5c')
  })

  it('rejects malformed values and CSS injection attempts', () => {
    for (const value of ['red', '#fff', '#12345g', '#000000; } body { display: none']) {
      expect(() => validatePrimaryColor(value)).toThrowError(
        expect.objectContaining({ code: 'invalid_color' }),
      )
    }
  })

  it('rejects colors without AA contrast on white', () => {
    try {
      validatePrimaryColor('#ffd400')
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError)
      expect((error as DomainError).code).toBe('low_contrast')
    }
  })
})

describe('invitation mail', () => {
  const mail = buildInvitationMail({
    to: 'neu@example.org',
    organizationName: 'Gründungszentrum Nordstadt',
    inviterName: 'Katrin Albers',
    role: 'founder',
    teamName: 'SolarSense',
    link: 'http://localhost:3400/einladung/abc',
    locale: 'de',
  })

  it('contains link, organization, role and validity in German plain text', () => {
    expect(mail.to).toBe('neu@example.org')
    expect(mail.subject).toContain('Gründungszentrum Nordstadt')
    expect(mail.text).toContain('http://localhost:3400/einladung/abc')
    expect(mail.text).toContain('Gründer:in im Team „SolarSense“')
    expect(mail.text).toContain('7 Tage')
  })

  it('is written in the language of the invitation (M7)', () => {
    const english = buildInvitationMail({
      to: 'new@example.org',
      organizationName: 'Gründungszentrum Nordstadt',
      inviterName: 'Katrin Albers',
      role: 'founder',
      teamName: 'SolarSense',
      link: 'http://localhost:3400/einladung/abc',
      locale: 'en',
    })
    expect(english.subject).toContain('Gründungszentrum Nordstadt')
    expect(english.text).toContain('Founder')
    expect(english.text).toContain('7 days')
    expect(english.text).not.toMatch(/Gründer:in|Tage|\{\w+\}/)
  })
})
