import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import customersClean from '../../fixtures/customers-clean.csv?raw'
import customersErrors from '../../fixtures/customers-errors.csv?raw'
import customersWarnings from '../../fixtures/customers-warnings.csv?raw'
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

describe('UploadPage: pipeline warnings modal (US-4)', () => {
  async function uploadFileWithWarnings() {
    const opened = await openUploadPage()
    await opened.user.upload(
      screen.getByLabelText('CSV file'),
      csvFile(customersWarnings, 'customers-warnings.csv'),
    )
    await opened.user.click(screen.getByRole('button', { name: 'Upload' }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Pipeline warnings',
    })
    return { ...opened, dialog }
  }

  it('lists each warning with its row number (AC-4.1)', async () => {
    const { dialog } = await uploadFileWithWarnings()

    const items = within(
      within(dialog).getByRole('list', { name: 'Warnings' }),
    ).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Row 3: Empty value in "email"',
      'Row 4: Invalid email "chen.wei@example"',
      'Row 5: Invalid date "2026-02-30" (expected YYYY-MM-DD)',
      'Row 7: Duplicate customer_id "C003" (first in row 4)',
    ])
  })

  it('closes on Cancel and creates no run (AC-4.2)', async () => {
    const { user, services, dialog } = await uploadFileWithWarnings()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    await expect(services.runs.listRuns()).resolves.toEqual([])
  })

  it('creates a "Succeeded with warnings" run on Run anyway (AC-4.3)', async () => {
    const { user, services, dialog } = await uploadFileWithWarnings()

    await user.click(within(dialog).getByRole('button', { name: 'Run anyway' }))

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Run succeeded with warnings',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      '4 warnings were accepted.',
    )
    await expect(services.runs.listRuns()).resolves.toEqual([
      expect.objectContaining({
        fileName: 'customers-warnings.csv',
        status: 'Succeeded with warnings',
        rowCount: 6,
        warningCount: 4,
      }),
    ])
  })

  it('focuses Cancel when it opens', async () => {
    const { dialog } = await uploadFileWithWarnings()

    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('keeps keyboard focus inside the modal (AC-4.4)', async () => {
    const { user, dialog } = await uploadFileWithWarnings()

    await user.tab()
    await user.tab()
    await user.tab()

    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it('closes on Escape like Cancel and returns focus to Upload (AC-4.4)', async () => {
    const { user, services } = await uploadFileWithWarnings()

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'Upload' })).toHaveFocus()
    await expect(services.runs.listRuns()).resolves.toEqual([])
  })
})
