import { describe, expect, it } from 'vitest'
import {
  isCurrency,
  isIsoDate,
  isPositiveAmount,
  isValidEmail,
} from './value-rules'

describe('isValidEmail', () => {
  it.each(['ana@example.com', 'a.b+tag@mail.example.org'])(
    'accepts %s',
    (value) => {
      expect(isValidEmail(value)).toBe(true)
    },
  )

  it.each(['ana', 'ana@', '@example.com', 'ana@example', 'a na@example.com'])(
    'rejects %s',
    (value) => {
      expect(isValidEmail(value)).toBe(false)
    },
  )
})

describe('isIsoDate', () => {
  it.each(['2026-01-31', '2024-02-29'])('accepts %s', (value) => {
    expect(isIsoDate(value)).toBe(true)
  })

  it.each([
    ['a day that does not exist', '2026-02-30'],
    ['February 29 in a non-leap year', '2026-02-29'],
    ['month 13', '2026-13-01'],
    ['a day-first date', '31-01-2026'],
    ['a date with slashes', '2026/01/31'],
    ['a date with a time', '2026-01-31T10:00:00Z'],
  ])('rejects %s', (_case, value) => {
    expect(isIsoDate(value)).toBe(false)
  })
})

describe('isPositiveAmount', () => {
  it.each(['1', '12.50', '0.01'])('accepts %s', (value) => {
    expect(isPositiveAmount(value)).toBe(true)
  })

  it.each(['0', '0.00', '-5', '1e3', '12,50', 'abc', '.5'])(
    'rejects %s',
    (value) => {
      expect(isPositiveAmount(value)).toBe(false)
    },
  )
})

describe('isCurrency', () => {
  it.each(['USD', 'EUR', 'INR'])('accepts %s', (value) => {
    expect(isCurrency(value)).toBe(true)
  })

  it.each(['usd', 'GBP', ''])('rejects "%s"', (value) => {
    expect(isCurrency(value)).toBe(false)
  })
})
