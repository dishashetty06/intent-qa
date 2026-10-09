import { describe, expect, it } from 'vitest'
import { findPipeline, type Pipeline } from './pipelines'
import { validateCsv } from './validate-csv'

function pipeline(id: string): Pipeline {
  const found = findPipeline(id)
  if (!found) {
    throw new Error(`Unknown pipeline ${id}`)
  }
  return found
}

const customers = pipeline('customer-import')
const sales = pipeline('sales-transactions')

function csv(...lines: string[]): string {
  return lines.join('\n') + '\n'
}

describe('validateCsv: structure', () => {
  it('accepts a clean file and counts its data rows', () => {
    const result = validateCsv(
      customers,
      csv(
        'customer_id,email,signup_date',
        'C001,ana@example.com,2026-01-15',
        'C002,ben@example.com,2026-02-01',
      ),
    )

    expect(result).toEqual({ errors: [], warnings: [], rowCount: 2 })
  })

  it('handles a byte-order mark and Windows line endings', () => {
    const text =
      '﻿customer_id,email,signup_date\r\nC001,ana@example.com,2026-01-15\r\n'

    expect(validateCsv(customers, text)).toEqual({
      errors: [],
      warnings: [],
      rowCount: 1,
    })
  })

  it('accepts columns in any order and ignores extra columns', () => {
    const result = validateCsv(
      customers,
      csv(
        'signup_date,notes,email,customer_id',
        '2026-01-15,vip,ana@example.com,C001',
      ),
    )

    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('rejects a file with no content', () => {
    expect(validateCsv(customers, '').errors).toEqual([
      { message: 'The file is empty' },
    ])
  })

  it('rejects a file with a header but no data rows', () => {
    expect(
      validateCsv(customers, csv('customer_id,email,signup_date')).errors,
    ).toEqual([{ message: 'The file has no data rows' }])
  })

  it('rejects a file that misses required columns, naming each one', () => {
    const result = validateCsv(customers, csv('customer_id,name', 'C001,Ana'))

    expect(result.errors).toEqual([
      { message: 'Missing required column "email"', column: 'email' },
      {
        message: 'Missing required column "signup_date"',
        column: 'signup_date',
      },
    ])
    expect(result.warnings).toEqual([])
  })

  it('rejects malformed CSV', () => {
    const result = validateCsv(
      customers,
      csv('customer_id,email,signup_date', 'C001,"ana@example.com,2026-01-15'),
    )

    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]?.message).toMatch(/^The file is not valid CSV: /)
  })
})

describe('validateCsv: row warnings', () => {
  it('warns about an empty value with its row number', () => {
    const result = validateCsv(
      customers,
      csv(
        'customer_id,email,signup_date',
        'C001,ana@example.com,2026-01-15',
        'C002,,2026-02-01',
      ),
    )

    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([
      { row: 3, column: 'email', message: 'Empty value in "email"' },
    ])
  })

  it('skips blank lines when counting rows', () => {
    const result = validateCsv(
      customers,
      csv('customer_id,email,signup_date', '', 'C001,not-an-email,2026-01-15'),
    )

    expect(result.warnings).toEqual([
      { row: 2, column: 'email', message: 'Invalid email "not-an-email"' },
    ])
  })

  it('warns about invalid emails and dates', () => {
    const result = validateCsv(
      customers,
      csv('customer_id,email,signup_date', 'C001,ana@,15-01-2026'),
    )

    expect(result.warnings).toEqual([
      { row: 2, column: 'email', message: 'Invalid email "ana@"' },
      {
        row: 2,
        column: 'signup_date',
        message: 'Invalid date "15-01-2026" (expected YYYY-MM-DD)',
      },
    ])
  })

  it('warns about a duplicate ID and names the first row', () => {
    const result = validateCsv(
      customers,
      csv(
        'customer_id,email,signup_date',
        'C001,ana@example.com,2026-01-15',
        'C002,ben@example.com,2026-02-01',
        'C001,cat@example.com,2026-03-01',
      ),
    )

    expect(result.warnings).toEqual([
      {
        row: 4,
        column: 'customer_id',
        message: 'Duplicate customer_id "C001" (first in row 2)',
      },
    ])
  })

  it('warns when a row has the wrong number of values', () => {
    const result = validateCsv(
      customers,
      csv(
        'customer_id,email,signup_date',
        'C001,ana@example.com,2026-01-15,extra',
      ),
    )

    expect(result.warnings).toEqual([
      { row: 2, message: 'Expected 3 values but found 4' },
    ])
  })

  it('warns about invalid amounts and currencies', () => {
    const result = validateCsv(
      sales,
      csv(
        'order_id,amount,currency,order_date',
        'O001,0,usd,2026-01-15',
        'O002,19.99,EUR,2026-01-16',
      ),
    )

    expect(result.warnings).toEqual([
      {
        row: 2,
        column: 'amount',
        message: 'Invalid amount "0" (must be a number greater than 0)',
      },
      {
        row: 2,
        column: 'currency',
        message: 'Invalid currency "usd" (expected USD, EUR, INR)',
      },
    ])
    expect(result.rowCount).toBe(2)
  })
})
