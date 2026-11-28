/**
 * Calendar helpers. All appointments are shown in the platform time zone,
 * independent of the server's or the browser's zone. Pure functions.
 */
export const CALENDAR_TIME_ZONE = 'Europe/Berlin'

const MS_PER_DAY = 86_400_000
const pad = (value: number, length = 2) => String(value).padStart(length, '0')

interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

const partsFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CALENDAR_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function zonedParts(date: Date): ZonedParts {
  const parts: Record<string, number> = {}
  for (const part of partsFormat.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour!,
    minute: parts.minute!,
  }
}

/** Calendar day (`YYYY-MM-DD`) of an instant in the platform time zone. */
export function zonedDayKey(value: string | Date): string {
  const p = zonedParts(new Date(value))
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Instant → value for `<input type="datetime-local">` in the platform time zone. */
export function toZonedInput(value: string | Date): string {
  const p = zonedParts(new Date(value))
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/

/**
 * Wall-clock time in the platform time zone (`YYYY-MM-DDTHH:mm` or a plain
 * day) → instant. Times skipped by daylight saving resolve to the later hour.
 */
export function fromZonedInput(value: string): Date {
  const match = LOCAL.exec(value)
  if (!match) throw new Error(`Invalid local date time: ${value}`)
  const [year, month, day, hour, minute] = match.slice(1).map((part) => Number(part ?? 0))
  const wanted = Date.UTC(year!, month! - 1, day!, hour!, minute!)
  // Start from "as if UTC" and correct by the zone offset; twice, because the
  // first guess may land on the other side of a daylight saving switch.
  let instant = wanted
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(instant))
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    instant += wanted - shown
  }
  return new Date(instant)
}

/** Adds days to a calendar day key. */
export function addDays(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number)
  const date = new Date(Date.UTC(year!, month! - 1, day! + days))
  return date.toISOString().slice(0, 10)
}

/** `YYYY-MM` shifted by a number of months. */
export function addMonths(monthKey: string, months: number): string {
  const [year, month] = monthKey.split('-').map(Number)
  const date = new Date(Date.UTC(year!, month! - 1 + months, 1))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export interface CalendarDay {
  /** `YYYY-MM-DD` */
  key: string
  day: number
  inMonth: boolean
}

/**
 * Weeks (Monday first) that cover a month, including the leading and trailing
 * days of the neighbouring months.
 */
export function monthGrid(monthKey: string): CalendarDay[][] {
  const [year, month] = monthKey.split('-').map(Number)
  const first = Date.UTC(year!, month! - 1, 1)
  const daysInMonth = new Date(Date.UTC(year!, month!, 0)).getUTCDate()
  // getUTCDay: 0 = Sunday … 6 = Saturday → days since Monday.
  const lead = (new Date(first).getUTCDay() + 6) % 7
  const weekCount = Math.ceil((lead + daysInMonth) / 7)

  const weeks: CalendarDay[][] = []
  for (let week = 0; week < weekCount; week++) {
    const days: CalendarDay[] = []
    for (let weekday = 0; weekday < 7; weekday++) {
      const date = new Date(first + (week * 7 + weekday - lead) * MS_PER_DAY)
      days.push({
        key: date.toISOString().slice(0, 10),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month! - 1,
      })
    }
    weeks.push(days)
  }
  return weeks
}

/** First and last (inclusive) day shown in the grid of a month. */
export function gridRange(monthKey: string): { from: string; to: string } {
  const weeks = monthGrid(monthKey)
  return { from: weeks[0]![0]!.key, to: weeks.at(-1)![6]!.key }
}

/** Groups items by the calendar day of their start. */
export function groupByDay<T extends { startsAt: string }>(items: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = zonedDayKey(item.startsAt)
    const list = groups.get(key)
    if (list) list.push(item)
    else groups.set(key, [item])
  }
  return groups
}
