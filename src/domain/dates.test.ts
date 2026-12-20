import { describe, expect, it } from 'vitest'
import { daysBetween, formatUkDate, isoDaysBefore, parseUkDate } from './dates'

describe('parseUkDate', () => {
  it('treats slash dates as day/month/year', () => {
    expect(parseUkDate('03/04/2024')).toBe('2024-04-03')
    expect(parseUkDate('03-04-2024')).toBe('2024-04-03')
    expect(parseUkDate('3/4/24')).toBe('2024-04-03')
    expect(parseUkDate('03.04.2024')).toBe('2024-04-03')
  })

  it('reads ISO dates, including a time suffix', () => {
    expect(parseUkDate('2024-04-03')).toBe('2024-04-03')
    expect(parseUkDate('2024-04-03T14:00:00Z')).toBe('2024-04-03')
    expect(parseUkDate('2024/04/03')).toBe('2024-04-03')
  })

  it('rejects impossible dates and blanks', () => {
    expect(parseUkDate('32/01/2024')).toBeNull()
    expect(parseUkDate('29/02/2023')).toBeNull()
    expect(parseUkDate('29/02/2024')).toBe('2024-02-29')
    expect(parseUkDate('')).toBeNull()
    expect(parseUkDate('not a date')).toBeNull()
  })
})

describe('date differences', () => {
  it('counts whole days and formats in British English', () => {
    expect(daysBetween('2024-01-01', '2024-02-01')).toBe(31)
    expect(daysBetween('2024-01-01', '2024-02-02')).toBe(32)
    expect(isoDaysBefore('2026-06-15', 110)).toBe('2026-02-25')
    expect(formatUkDate('2026-01-15', 'long')).toBe('15 January 2026')
  })
})
