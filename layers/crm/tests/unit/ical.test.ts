import { describe, expect, it } from 'vitest'
import { buildCalendar, escapeText, foldLine } from '../../server/services/ical'

const encoder = new TextEncoder()

describe('escapeText', () => {
  it('escapes backslash, semicolon, comma and line breaks', () => {
    expect(escapeText('a\\b; c, d\ne')).toBe('a\\\\b\\; c\\, d\\ne')
  })
})

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:kurz')).toBe('SUMMARY:kurz')
  })

  it('folds after 75 octets without splitting multi-byte characters', () => {
    const line = `SUMMARY:${'Prüfungsantrag für das Patent über Ertragsprognosen '.repeat(4)}`
    const folded = foldLine(line)
    const parts = folded.split('\r\n')
    expect(parts.length).toBeGreaterThan(1)
    for (const part of parts) expect(encoder.encode(part).length).toBeLessThanOrEqual(75)
    for (const part of parts.slice(1)) expect(part.startsWith(' ')).toBe(true)
    // Unfolding restores the original line.
    expect(parts.map((part, index) => (index === 0 ? part : part.slice(1))).join('')).toBe(line)
  })
})

describe('buildCalendar', () => {
  it('writes timed and all-day events with CRLF line endings', () => {
    const ics = buildCalendar({
      name: 'Hochschule Nordstadt – Gründungsplattform',
      now: new Date('2026-11-28T08:00:00Z'),
      events: [
        {
          uid: 'appointment-1@example.org',
          summary: 'Beratung (SolarSense)',
          start: new Date('2026-12-01T09:00:00Z'),
          end: new Date('2026-12-01T10:00:00Z'),
          location: 'Raum 1, Gebäude A',
          url: 'https://example.org/kalender?monat=2026-12',
        },
        { uid: 'ip-deadline-2@example.org', summary: 'Frist: Prüfungsantrag', start: '2026-12-31' },
      ],
    })
    const lines = ics.split('\r\n')
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(lines).toContain('DTSTART:20261201T090000Z')
    expect(lines).toContain('DTEND:20261201T100000Z')
    expect(lines).toContain('LOCATION:Raum 1\\, Gebäude A')
    expect(lines).toContain('DTSTART;VALUE=DATE:20261231')
    // All-day events end (exclusively) on the next day, across the year boundary.
    expect(lines).toContain('DTEND;VALUE=DATE:20270101')
    expect(lines).toContain('DTSTAMP:20261128T080000Z')
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(2)
  })
})
