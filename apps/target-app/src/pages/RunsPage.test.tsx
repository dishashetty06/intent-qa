import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import customersClean from '../../fixtures/customers-clean.csv?raw'
import { createMockRunsService, type NewRun } from '@/api/runs'
import { renderRoute } from '@/test/render-route'

const cleanRun: NewRun = {
  pipelineId: 'customer-import',
  pipelineName: 'Customer Import',
  fileName: 'customers-clean.csv',
  status: 'Succeeded',
  rowCount: 6,
  warningCount: 0,
}

const warningsRun: NewRun = {
  pipelineId: 'sales-transactions',
  pipelineName: 'Sales Transactions',
  fileName: 'sales-warnings.csv',
  status: 'Succeeded with warnings',
  rowCount: 5,
  warningCount: 3,
}

function cellTexts(row: HTMLElement): (string | null)[] {
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)
}

describe('RunsPage (US-5)', () => {
  it('shows "No runs yet" when there are no runs (AC-5.2)', async () => {
    renderRoute('/runs', { signedIn: true })

    expect(await screen.findByText('No runs yet')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows each run in a table, newest first (AC-5.1)', async () => {
    const runs = createMockRunsService({ delayMs: 0 })
    await runs.createRun(cleanRun)
    await runs.createRun(warningsRun)

    renderRoute('/runs', { signedIn: true, services: { runs } })

    const table = await screen.findByRole('table', {
      name: 'Pipeline runs, newest first',
    })
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Pipeline', 'File name', 'Status', 'Rows', 'Warnings'])
    const dataRows = within(table).getAllByRole('row').slice(1)
    expect(dataRows.map(cellTexts)).toEqual([
      [
        'Sales Transactions',
        'sales-warnings.csv',
        'Succeeded with warnings',
        '5',
        '3',
      ],
      ['Customer Import', 'customers-clean.csv', 'Succeeded', '6', '0'],
    ])
  })

  it('shows a loading message while runs load', () => {
    renderRoute('/runs', {
      signedIn: true,
      services: { runs: createMockRunsService({ delayMs: 50 }) },
    })

    expect(screen.getByRole('status')).toHaveTextContent('Loading runs…')
  })
})

describe('RunsPage after an upload', () => {
  it('shows the new run at once, without a stale empty list', async () => {
    const user = userEvent.setup()
    // A small delay, like the real app, so a stale cache would be visible.
    renderRoute('/runs', {
      signedIn: true,
      services: { runs: createMockRunsService({ delayMs: 20 }) },
    })
    await screen.findByText('No runs yet')

    await user.click(screen.getByRole('link', { name: 'Pipelines' }))
    await user.click(await screen.findByTestId('upload-link-customer-import'))
    await user.upload(
      await screen.findByLabelText('CSV file'),
      new File([customersClean], 'customers-clean.csv', { type: 'text/csv' }),
    )
    await user.click(screen.getByRole('button', { name: 'Upload' }))
    await user.click(await screen.findByRole('link', { name: 'View runs' }))

    // No waiting: the table must be there on the first render of the page.
    const table = screen.getByRole('table')
    expect(within(table).getByText('customers-clean.csv')).toBeInTheDocument()
  })
})
