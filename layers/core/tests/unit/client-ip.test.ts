import { describe, expect, it } from 'vitest'
import { resolveClientIp } from '../../server/services/client-ip'

describe('resolveClientIp', () => {
  it('ignores X-Forwarded-For without a trusted proxy (no spoofing)', () => {
    expect(
      resolveClientIp({
        forwardedFor: '203.0.113.9',
        remoteAddress: '::ffff:198.51.100.4',
        trustProxy: false,
      }),
    ).toBe('198.51.100.4')
  })

  it('takes the entry the proxy appended, not what the client sent', () => {
    expect(
      resolveClientIp({
        forwardedFor: '1.2.3.4, 203.0.113.9',
        remoteAddress: '172.18.0.5',
        trustProxy: true,
      }),
    ).toBe('203.0.113.9')
    expect(
      resolveClientIp({
        forwardedFor: ['1.2.3.4', '2001:db8::1'],
        remoteAddress: '172.18.0.5',
        trustProxy: true,
      }),
    ).toBe('2001:db8::1')
  })

  it('falls back to the connection and rejects garbage', () => {
    expect(
      resolveClientIp({ forwardedFor: undefined, remoteAddress: '172.18.0.5', trustProxy: true }),
    ).toBe('172.18.0.5')
    expect(
      resolveClientIp({ forwardedFor: '<script>', remoteAddress: '172.18.0.5', trustProxy: true }),
    ).toBe('172.18.0.5')
    expect(
      resolveClientIp({ forwardedFor: undefined, remoteAddress: undefined, trustProxy: false }),
    ).toBeNull()
  })
})
