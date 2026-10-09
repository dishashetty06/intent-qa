import { describe, expect, it } from 'vitest'
import { findPipeline, PIPELINES } from './pipelines'

describe('pipelines', () => {
  it('defines the two pipelines from the spec', () => {
    expect(PIPELINES.map((pipeline) => pipeline.name)).toEqual([
      'Customer Import',
      'Sales Transactions',
    ])
  })

  it('defines the required columns for each pipeline', () => {
    expect(
      findPipeline('customer-import')?.columns.map((column) => column.name),
    ).toEqual(['customer_id', 'email', 'signup_date'])
    expect(
      findPipeline('sales-transactions')?.columns.map((column) => column.name),
    ).toEqual(['order_id', 'amount', 'currency', 'order_date'])
  })

  it('uses a required column as the unique ID column', () => {
    for (const pipeline of PIPELINES) {
      expect(pipeline.columns.map((column) => column.name)).toContain(
        pipeline.idColumn,
      )
    }
  })

  it('returns undefined for an unknown pipeline ID', () => {
    expect(findPipeline('unknown')).toBeUndefined()
  })
})
