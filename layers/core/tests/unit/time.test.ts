import { describe, expect, it } from 'vitest'
import { addMonthsToDay, daysBetween, isDayKey, todayKey } from '../../shared/time'

describe('platform time helpers', () => {
  it('counts whole days, also across daylight saving and year boundaries', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2026-11-28', '2026-11-20')).toBe(-8)
  })

  it('adds months and clamps to the last day of the month', () => {
    expect(addMonthsToDay('2026-03-15', 12)).toBe('2027-03-15')
    expect(addMonthsToDay('2026-08-31', 6)).toBe('2027-02-28')
    expect(addMonthsToDay('2027-08-31', 6)).toBe('2028-02-29')
    expect(addMonthsToDay('2026-01-31', 1)).toBe('2026-02-28')
  })

  it('accepts only real calendar days', () => {
    expect(isDayKey('2028-02-29')).toBe(true)
    expect(isDayKey('2027-02-29')).toBe(false)
    expect(isDayKey('2026-13-01')).toBe(false)
    expect(isDayKey('2026-1-01')).toBe(false)
    expect(isDayKey(20261201)).toBe(false)
  })

  it('takes today in Europe/Berlin, not in UTC', () => {
    // 23:30 UTC on 31 December is already 1 January in Berlin.
    expect(todayKey(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })
})
