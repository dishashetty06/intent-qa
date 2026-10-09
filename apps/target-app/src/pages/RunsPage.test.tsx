import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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
