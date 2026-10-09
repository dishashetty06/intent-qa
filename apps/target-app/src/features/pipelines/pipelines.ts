import {
  CURRENCIES,
  isCurrency,
  isIsoDate,
  isPositiveAmount,
  isValidEmail,
} from './value-rules'

export interface ColumnSpec {
  name: string
  /** Shown to the user on the Pipelines page (AC-2.1). */
  rule: string
  /** Returns a problem message for an invalid non-empty value, else null. */
  check?: (value: string) => string | null
}

export interface Pipeline {
  id: string
  name: string
  description: string
  /** Column whose values must be unique in the file. */
  idColumn: string
  columns: readonly ColumnSpec[]
}

function uniqueId(name: string): ColumnSpec {
  return { name, rule: 'Must be unique in the file' }
}

function isoDateColumn(name: string): ColumnSpec {
  return {
    name,
    rule: 'Must be an ISO date (YYYY-MM-DD)',
    check: (value) =>
      isIsoDate(value) ? null : `Invalid date "${value}" (expected YYYY-MM-DD)`,
  }
}

export const PIPELINES: readonly Pipeline[] = [
  {
    id: 'customer-import',
    name: 'Customer Import',
    description: 'Loads new customer sign-ups into the CRM.',
    idColumn: 'customer_id',
    columns: [
      uniqueId('customer_id'),
      {
        name: 'email',
        rule: 'Must be a valid email format',
        check: (value) =>
          isValidEmail(value) ? null : `Invalid email "${value}"`,
      },
      isoDateColumn('signup_date'),
    ],
  },
  {
    id: 'sales-transactions',
    name: 'Sales Transactions',
    description: 'Loads completed orders into the finance ledger.',
    idColumn: 'order_id',
    columns: [
      uniqueId('order_id'),
      {
        name: 'amount',
        rule: 'Must be a number greater than 0',
        check: (value) =>
          isPositiveAmount(value)
            ? null
            : `Invalid amount "${value}" (must be a number greater than 0)`,
      },
      {
        name: 'currency',
        rule: `Must be one of ${CURRENCIES.join(', ')}`,
        check: (value) =>
          isCurrency(value)
            ? null
            : `Invalid currency "${value}" (expected ${CURRENCIES.join(', ')})`,
      },
      isoDateColumn('order_date'),
    ],
  },
]

export function findPipeline(id: string): Pipeline | undefined {
  return PIPELINES.find((pipeline) => pipeline.id === id)
}
