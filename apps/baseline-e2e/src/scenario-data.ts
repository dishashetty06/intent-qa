import { fileURLToPath } from 'node:url'

// Test data shared by both suites, so that only the locators differ between
// them. The texts copy what the target app shows, as in any E2E suite.

export const CREDENTIALS = {
  email: 'analyst@example.com',
  password: 'Pipeline#2026',
} as const

export const WRONG_PASSWORD = 'not-the-password'

const FIXTURES_DIR = new URL('../../target-app/fixtures/', import.meta.url)

function fixture(name: string): string {
  return fileURLToPath(new URL(name, FIXTURES_DIR))
}

export const FILES = {
  customersClean: fixture('customers-clean.csv'),
  customersErrors: fixture('customers-errors.csv'),
  customersWarnings: fixture('customers-warnings.csv'),
  salesWarnings: fixture('sales-warnings.csv'),
} as const

export const PIPELINES = {
  customerImport: {
    name: 'Customer Import',
    requiredColumns: ['customer_id', 'email', 'signup_date'],
  },
  salesTransactions: {
    name: 'Sales Transactions',
    requiredColumns: ['order_id', 'amount', 'currency', 'order_date'],
  },
} as const

export const TEXTS = {
  signInHeading: 'Sign in',
  pipelinesHeading: 'Pipelines',
  runsHeading: 'Runs',
  invalidCredentials: 'Invalid email or password',
  rejectedTitle: 'The file was rejected',
  missingSignupDate: 'Missing required column "signup_date"',
  runSucceeded: 'Run succeeded',
  cleanUploadSummary: '6 rows from customers-clean.csv were processed.',
  runSucceededWithWarnings: 'Run succeeded with warnings',
  statusSucceededWithWarnings: 'Succeeded with warnings',
  noRuns: 'No runs yet',
  customersWarnings: [
    'Row 3: Empty value in "email"',
    'Row 4: Invalid email "chen.wei@example"',
    'Row 5: Invalid date "2026-02-30" (expected YYYY-MM-DD)',
    'Row 7: Duplicate customer_id "C003" (first in row 4)',
  ],
} as const
