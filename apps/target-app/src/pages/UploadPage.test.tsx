import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import customersClean from '../../fixtures/customers-clean.csv?raw'
import customersErrors from '../../fixtures/customers-errors.csv?raw'
import { renderRoute } from '@/test/render-route'

function csvFile(content: string, name: string): File {
  return new File([content], name, { type: 'text/csv' })
}

async function openUploadPage(options?: { applyAccept: boolean }) {
  const user = userEvent.setup(options)
  const { services } = renderRoute('/pipelines/customer-import/upload', {
    signedIn: true,
  })
  await screen.findByRole('heading', {
    level: 1,
    name: 'Upload data to Customer Import',
  })
  return { user, services }
}

describe('UploadPage: upload and validate (US-3)', () => {
  it('has a file input that accepts CSV files only (AC-3.1)', async () => {
    await openUploadPage()

    expect(screen.getByLabelText('CSV file')).toHaveAttribute(
      'accept',
      '.csv,text/csv',
    )
  })

  it('asks for a file when none is chosen', async () => {
    const { user } = await openUploadPage()

    await user.click(screen.getByRole('button', { name: 'Upload' }))

    const input = screen.getByLabelText('CSV file')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(
      'CSV files up to 1 MB. Choose a CSV file',
    )
    expect(input).toHaveFocus()
  })

  it('lists the errors and creates no run for a file with errors (AC-3.2)', async () => {
    const { user, services } = await openUploadPage()

    await user.upload(
      screen.getByLabelText('CSV file'),
      csvFile(customersErrors, 'customers-errors.csv'),
    )
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The file was rejected')
    expect(alert).toHaveTextContent('Missing required column "signup_date"')
    await expect(services.runs.listRuns()).resolves.toEqual([])
  })

  it('rejects a file that is not CSV, even if the browser allows it', async () => {
    // A user can pick "All files" in the file dialog, so `accept` is only a hint.
    const { user } = await openUploadPage({ applyAccept: false })

    await user.upload(
      screen.getByLabelText('CSV file'),
      new File(['x'], 'customers.xlsx'),
    )
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only .csv files are accepted',
    )
  })

  it('creates a Succeeded run and shows a success message for a clean file (AC-3.3)', async () => {
    const { user, services } = await openUploadPage()

    await user.upload(
      screen.getByLabelText('CSV file'),
      csvFile(customersClean, 'customers-clean.csv'),
    )
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Run succeeded')
    expect(alert).toHaveTextContent(
      '6 rows from customers-clean.csv were processed.',
    )
    await expect(services.runs.listRuns()).resolves.toEqual([
      expect.objectContaining({
        fileName: 'customers-clean.csv',
        status: 'Succeeded',
        rowCount: 6,
        warningCount: 0,
      }),
    ])
  })

  it('clears the previous result when a new file is chosen', async () => {
    const { user } = await openUploadPage()
    const input = screen.getByLabelText('CSV file')
    await user.upload(input, csvFile(customersErrors, 'customers-errors.csv'))
    await user.click(screen.getByRole('button', { name: 'Upload' }))
    await screen.findByRole('alert')

    await user.upload(input, csvFile(customersClean, 'customers-clean.csv'))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
