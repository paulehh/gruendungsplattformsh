/**
 * Minimal iCalendar (RFC 5545) writer for the personal calendar feed.
 * Pure functions – no I/O.
 */
export interface IcsEvent {
  uid: string
  summary: string
  /** Timed event (instants) or all-day event (`YYYY-MM-DD`, end exclusive is derived). */
  start: Date | string
  end?: Date | null
  location?: string
  url?: string
}

/** Escapes TEXT values: backslash, semicolon, comma and line breaks. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

const encoder = new TextEncoder()

/**
 * Folds a content line after 75 octets (continuation lines start with a
 * space) without splitting a UTF-8 character.
 */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    const limit = parts.length === 0 ? 75 : 74
    if (size + bytes > limit) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += char
    size += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

const utcStamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
const dayStamp = (day: string) => day.replaceAll('-', '')

function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

export function buildCalendar(input: { name: string; events: IcsEvent[]; now: Date }): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gruendungsplattform//Kalender//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(input.name)}`,
    'X-WR-TIMEZONE:Europe/Berlin',
  ]
  for (const event of input.events) {
    lines.push('BEGIN:VEVENT', `UID:${event.uid}`, `DTSTAMP:${utcStamp(input.now)}`)
    if (typeof event.start === 'string') {
      lines.push(
        `DTSTART;VALUE=DATE:${dayStamp(event.start)}`,
        `DTEND;VALUE=DATE:${dayStamp(nextDay(event.start))}`,
        'TRANSP:TRANSPARENT',
      )
    } else {
      lines.push(`DTSTART:${utcStamp(event.start)}`)
      if (event.end) lines.push(`DTEND:${utcStamp(event.end)}`)
    }
    lines.push(`SUMMARY:${escapeText(event.summary)}`)
    if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`)
    if (event.url) lines.push(`URL:${event.url}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
