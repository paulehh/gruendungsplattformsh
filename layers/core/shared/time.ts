/**
 * Dates in the platform time zone. All appointments and deadlines are shown
 * and computed in Europe/Berlin, independent of the server's or the
 * browser's zone. Pure functions, usable on client and server.
 */

const MS_PER_DAY = 86_400_000
const pad = (value: number, length = 2) => String(value).padStart(length, '0')

export const CALENDAR_TIME_ZONE = 'Europe/Berlin'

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

/** Today as `YYYY-MM-DD` in the platform time zone. */
export function todayKey(now: Date = new Date()): string {
  return zonedDayKey(now)
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const toUtc = (key: string) => {
    const [year, month, day] = key.split('-').map(Number)
    return Date.UTC(year!, month! - 1, day!)
  }
  return Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY)
}

/**
 * Adds calendar months to a day. Days that do not exist in the target month
 * fall back to its last day (31 August + 6 months → 28/29 February).
 */
export function addMonthsToDay(dayKey: string, months: number): string {
  const [year, month, day] = dayKey.split('-').map(Number)
  const target = new Date(Date.UTC(year!, month! - 1 + months, 1))
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate()
  target.setUTCDate(Math.min(day!, lastDay))
  return target.toISOString().slice(0, 10)
}

const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/** `YYYY-MM-DD` that is also a real calendar day. */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_KEY.test(value)) return false
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
}
