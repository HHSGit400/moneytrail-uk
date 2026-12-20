import { describe, expect, it } from 'vitest'
import { formatGBP, formatSignedGBP, parseUkAmount, penceToDecimal } from './money'

describe('parseUkAmount', () => {
  it('reads pounds, pence, commas, and the pound sign', () => {
    expect(parseUkAmount('£1,234.56')).toBe(123456)
    expect(parseUkAmount('1234.5')).toBe(123450)
    expect(parseUkAmount('£2,400.00')).toBe(240000)
    expect(parseUkAmount('GBP 12.00')).toBe(1200)
    expect(parseUkAmount('12.00 GBP')).toBe(1200)
  })

  it('reads negatives, DR markers, and bracketed amounts', () => {
    expect(parseUkAmount('-£10')).toBe(-1000)
    expect(parseUkAmount('(£20.00)')).toBe(-2000)
    expect(parseUkAmount('12.40 DR')).toBe(-1240)
    expect(parseUkAmount('£1,250.50 CR')).toBe(125050)
    expect(parseUkAmount('−18.40')).toBe(-1840)
  })

  it('rounds the third decimal and rejects blanks', () => {
    expect(parseUkAmount('1.005')).toBe(101)
    expect(parseUkAmount('1.004')).toBe(100)
    expect(parseUkAmount('')).toBeNull()
    expect(parseUkAmount('-')).toBeNull()
    expect(parseUkAmount('n/a')).toBeNull()
  })
})

describe('formatGBP', () => {
  it('formats signed and unsigned sterling', () => {
    expect(formatGBP(125050)).toBe('£1,250.50')
    expect(formatGBP(-1240)).toBe('-£12.40')
    expect(formatSignedGBP(125050)).toBe('+£1,250.50')
    expect(formatSignedGBP(-1240)).toBe('−£12.40')
    expect(formatSignedGBP(0)).toBe('£0.00')
    expect(penceToDecimal(-1240)).toBe('-12.40')
    expect(penceToDecimal(125050)).toBe('1250.50')
  })
})
