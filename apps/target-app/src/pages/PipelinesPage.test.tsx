import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/render-route'

async function openPipelinesPage() {
  const result = renderRoute('/pipelines', { signedIn: true })
  await screen.findByRole('heading', { level: 1, name: 'Pipelines' })
  return result
}

function pipelineItem(name: string): HTMLElement {
  const item = screen.getByRole('heading', { level: 2, name }).closest('li')
  if (!item) {
    throw new Error(`No list item for pipeline ${name}`)
  }
  return item
}

describe('PipelinesPage', () => {
  it('lists each pipeline with its description and required columns (AC-2.1)', async () => {
    await openPipelinesPage()

    const customers = within(pipelineItem('Customer Import'))
    expect(
      customers.getByText('Loads new customer sign-ups into the CRM.'),
    ).toBeInTheDocument()
    const table = customers.getByRole('table', { name: 'Required columns' })
    expect(
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0]?.textContent),
    ).toEqual(['customer_id', 'email', 'signup_date'])

    const sales = within(pipelineItem('Sales Transactions'))
    expect(sales.getByText('Must be one of USD, EUR, INR')).toBeInTheDocument()
  })

  it('opens the upload page for the chosen pipeline (AC-2.2)', async () => {
    const user = userEvent.setup()
    await openPipelinesPage()

    await user.click(
      within(pipelineItem('Sales Transactions')).getByRole('link', {
        name: 'Upload data',
      }),
    )

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Upload data to Sales Transactions',
      }),
    ).toBeInTheDocument()
  })
})

describe('UploadPage route', () => {
  it('shows the not-found page for an unknown pipeline', async () => {
    renderRoute('/pipelines/unknown/upload', { signedIn: true })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})
