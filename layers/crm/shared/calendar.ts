/**
 * Month grid of the calendar. Day arithmetic and the platform time zone live
 * in the core (`layers/core/shared/time.ts`) and are re-exported here.
 * Pure functions.
 */
import { addDays, zonedDayKey } from '../../core/shared/time'

export {
  addDays,
  CALENDAR_TIME_ZONE,
  fromZonedInput,
  toZonedInput,
  zonedDayKey,
} from '../../core/shared/time'

const MS_PER_DAY = 86_400_000
const pad = (value: number, length = 2) => String(value).padStart(length, '0')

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

/** First and last (inclusive) day of the month itself, e.g. for an export. */
export function monthRange(monthKey: string): { from: string; to: string } {
  return { from: `${monthKey}-01`, to: addDays(`${addMonths(monthKey, 1)}-01`, -1) }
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
