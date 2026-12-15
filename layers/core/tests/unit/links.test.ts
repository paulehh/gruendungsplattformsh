import { describe, expect, it } from 'vitest'
import { linkCreateSchema, linkHost } from '../../shared/links'

describe('links to files (N1)', () => {
  const parse = (url: string) => linkCreateSchema.safeParse({ title: 'Protokoll', url })

  it('accepts https addresses and normalizes them', () => {
    expect(parse('https://cloud.example.org/s/abc?dir=/Team#x').data?.url).toBe(
      'https://cloud.example.org/s/abc?dir=/Team#x',
    )
    expect(parse('  HTTPS://Cloud.Example.org/a b ').data?.url).toBe(
      'https://cloud.example.org/a%20b',
    )
  })

  it('refuses other schemes, incomplete addresses and credentials', () => {
    for (const url of [
      'http://cloud.example.org/s/abc',
      'javascript:alert(1)',
      'data:text/html,hi',
      'ftp://example.org/file',
      'https://',
      'cloud.example.org/s/abc',
      'https://user:secret@cloud.example.org/s/abc',
      'https://user@cloud.example.org/s/abc',
      `https://example.org/${'a'.repeat(2000)}`,
    ]) {
      expect(parse(url).success, url).toBe(false)
    }
  })

  it('needs a title of at most 200 characters', () => {
    const url = 'https://example.org/'
    expect(linkCreateSchema.safeParse({ title: '  ', url }).success).toBe(false)
    expect(linkCreateSchema.safeParse({ title: 'x'.repeat(201), url }).success).toBe(false)
    expect(linkCreateSchema.safeParse({ title: ' Ordner ', url }).data?.title).toBe('Ordner')
  })

  it('shows the host so everyone sees where a link leads', () => {
    expect(linkHost('https://cloud.example.org:8443/s/abc')).toBe('cloud.example.org:8443')
    expect(linkHost('not a url')).toBe('')
  })
})
