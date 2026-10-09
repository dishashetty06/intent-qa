import { describe, expect, it } from 'vitest'
import { checkUpload } from './check-upload'
import { findPipeline, type Pipeline } from './pipelines'

function customerImport(): Pipeline {
  const pipeline = findPipeline('customer-import')
  if (!pipeline) {
    throw new Error('Customer Import pipeline is missing')
  }
  return pipeline
}

describe('checkUpload', () => {
  it('rejects a non-CSV file without reading its content', async () => {
    const file = new File(['customer_id\n'], 'customers.xlsx')

    await expect(checkUpload(customerImport(), file)).resolves.toEqual({
      errors: [{ message: 'Only .csv files are accepted' }],
      warnings: [],
      rowCount: 0,
    })
  })

  it('validates the content of a CSV file', async () => {
    const file = new File(
      ['customer_id,email,signup_date\nC001,ana@,2026-01-05\n'],
      'customers.csv',
    )

    await expect(checkUpload(customerImport(), file)).resolves.toEqual({
      errors: [],
      warnings: [{ row: 2, column: 'email', message: 'Invalid email "ana@"' }],
      rowCount: 1,
    })
  })
})
