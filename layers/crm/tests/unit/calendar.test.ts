import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  fromZonedInput,
  gridRange,
  groupByDay,
  isMonthKey,
  monthGrid,
  monthRange,
  toZonedInput,
  zonedDayKey,
} from '../../shared/calendar'

describe('month grid', () => {
  it('starts every week on Monday and covers the whole month', () => {
    // November 2026 starts on a Sunday.
    const weeks = monthGrid('2026-11')
    expect(weeks).toHaveLength(6)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks[0]![0]).toEqual({ key: '2026-10-26', day: 26, inMonth: false })
    expect(weeks[0]![6]).toEqual({ key: '2026-11-01', day: 1, inMonth: true })
    expect(weeks.at(-1)![0]).toEqual({ key: '2026-11-30', day: 30, inMonth: true })
    expect(weeks.at(-1)![6]!.key).toBe('2026-12-06')
  })

  it('needs only four weeks for a February that starts on Monday', () => {
    const weeks = monthGrid('2027-02')
    expect(weeks).toHaveLength(4)
    expect(weeks.flat().every((day) => day.inMonth)).toBe(true)
  })

  it('handles leap years and the turn of the year', () => {
    expect(
      monthGrid('2028-02')
        .flat()
        .filter((day) => day.inMonth),
    ).toHaveLength(29)
    expect(monthGrid('2026-12').at(-1)![6]!.key).toBe('2027-01-03')
  })

  it('reports the first and last day shown', () => {
    expect(gridRange('2026-11')).toEqual({ from: '2026-10-26', to: '2026-12-06' })
  })

  it('reports the days of the month itself', () => {
    expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})

describe('month and day arithmetic', () => {
  it('shifts months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-11', 0)).toBe('2026-11')
  })

  it('shifts days across months', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('validates month keys', () => {
    expect(isMonthKey('2026-11')).toBe(true)
    expect(isMonthKey('2026-13')).toBe(false)
    expect(isMonthKey('2026-1')).toBe(false)
    expect(isMonthKey(undefined)).toBe(false)
  })
})

describe('platform time zone (Europe/Berlin)', () => {
  it('converts wall-clock time to an instant in winter and summer', () => {
    expect(fromZonedInput('2026-11-27T10:00').toISOString()).toBe('2026-11-27T09:00:00.000Z')
    expect(fromZonedInput('2026-07-01T10:00').toISOString()).toBe('2026-07-01T08:00:00.000Z')
  })

  it('treats a plain day as midnight in the platform time zone', () => {
    expect(fromZonedInput('2026-11-27').toISOString()).toBe('2026-11-26T23:00:00.000Z')
  })

  it('round-trips through the datetime-local format', () => {
    for (const value of ['2026-01-15T08:30', '2026-06-30T23:59', '2026-10-25T03:30']) {
      expect(toZonedInput(fromZonedInput(value))).toBe(value)
    }
  })

  it('stays correct around the daylight saving switches', () => {
    // 29 March 2026: 02:00 → 03:00. 25 October 2026: 03:00 → 02:00.
    expect(fromZonedInput('2026-03-29T01:30').toISOString()).toBe('2026-03-29T00:30:00.000Z')
    expect(fromZonedInput('2026-03-29T03:30').toISOString()).toBe('2026-03-29T01:30:00.000Z')
    expect(fromZonedInput('2026-10-25T04:00').toISOString()).toBe('2026-10-25T03:00:00.000Z')
  })

  it('assigns late-evening instants to the right calendar day', () => {
    expect(zonedDayKey('2026-11-27T23:30:00.000Z')).toBe('2026-11-28')
    expect(zonedDayKey('2026-07-01T21:59:00.000Z')).toBe('2026-07-01')
    expect(zonedDayKey('2026-07-01T22:00:00.000Z')).toBe('2026-07-02')
  })

  it('rejects malformed input', () => {
    expect(() => fromZonedInput('tomorrow')).toThrow()
  })

  it('groups appointments by their day', () => {
    const groups = groupByDay([
      { id: 1, startsAt: '2026-11-27T09:00:00.000Z' },
      { id: 2, startsAt: '2026-11-27T23:30:00.000Z' },
      { id: 3, startsAt: '2026-11-27T15:00:00.000Z' },
    ])
    expect(groups.get('2026-11-27')?.map((item) => item.id)).toEqual([1, 3])
    expect(groups.get('2026-11-28')?.map((item) => item.id)).toEqual([2])
  })
})
