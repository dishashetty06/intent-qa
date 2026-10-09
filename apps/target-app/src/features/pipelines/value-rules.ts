// Each rule checks one trimmed, non-empty cell value. Empty values are
// reported separately by the CSV validator.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const AMOUNT_PATTERN = /^\d+(\.\d+)?$/

export const CURRENCIES = ['USD', 'EUR', 'INR'] as const

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value)
}

/** True for a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false
  }
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** True for a plain decimal number greater than 0, such as `12` or `12.50`. */
export function isPositiveAmount(value: string): boolean {
  return AMOUNT_PATTERN.test(value) && Number(value) > 0
}

export function isCurrency(value: string): boolean {
  return (CURRENCIES as readonly string[]).includes(value)
}
