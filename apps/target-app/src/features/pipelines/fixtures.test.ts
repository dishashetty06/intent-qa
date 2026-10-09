import { describe, expect, it } from 'vitest'
import customersClean from '../../../fixtures/customers-clean.csv?raw'
import customersErrors from '../../../fixtures/customers-errors.csv?raw'
import customersWarnings from '../../../fixtures/customers-warnings.csv?raw'
import salesClean from '../../../fixtures/sales-clean.csv?raw'
import salesWarnings from '../../../fixtures/sales-warnings.csv?raw'
import { findPipeline, type Pipeline } from './pipelines'
import { validateCsv } from './validate-csv'

// The sample files are used for manual testing, the Playwright baselines and
// the agent's intents. These tests keep each file's outcome fixed.

function pipeline(id: string): Pipeline {
  const found = findPipeline(id)
  if (!found) {
    throw new Error(`Unknown pipeline ${id}`)
  }
  return found
}

function issueLocations(text: string, pipelineId: string) {
  return validateCsv(pipeline(pipelineId), text).warnings.map(
    ({ row, column }) => ({ row, column }),
  )
}

describe('sample CSV files', () => {
  it('customers-clean.csv passes with 6 rows', () => {
    expect(validateCsv(pipeline('customer-import'), customersClean)).toEqual({
      errors: [],
      warnings: [],
      rowCount: 6,
    })
  })

  it('customers-warnings.csv has one warning of each kind', () => {
    expect(issueLocations(customersWarnings, 'customer-import')).toEqual([
      { row: 3, column: 'email' },
      { row: 4, column: 'email' },
      { row: 5, column: 'signup_date' },
      { row: 7, column: 'customer_id' },
    ])
  })

  it('customers-errors.csv is rejected for the missing signup_date column', () => {
    expect(
      validateCsv(pipeline('customer-import'), customersErrors).errors,
    ).toEqual([
      {
        message: 'Missing required column "signup_date"',
        column: 'signup_date',
      },
    ])
  })

  it('sales-clean.csv passes with 5 rows', () => {
    expect(validateCsv(pipeline('sales-transactions'), salesClean)).toEqual({
      errors: [],
      warnings: [],
      rowCount: 5,
    })
  })

  it('sales-warnings.csv has amount, currency and empty-date warnings', () => {
    expect(issueLocations(salesWarnings, 'sales-transactions')).toEqual([
      { row: 3, column: 'amount' },
      { row: 4, column: 'currency' },
      { row: 5, column: 'order_date' },
    ])
  })
})
