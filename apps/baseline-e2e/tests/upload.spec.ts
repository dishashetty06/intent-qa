import { expect, test } from '../src/fixtures.ts'
import { FILES, PIPELINES, TEXTS } from '../src/scenario-data.ts'
import { signInAsAnalyst } from '../src/steps.ts'

test.describe('Upload and run', () => {
  test('S5: upload a clean file and find the run in Runs (AC-3.3, AC-5.1)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('open the Customer Import upload page', async () => {
      await app.pipelines.openUpload(PIPELINES.customerImport.name)
    })
    await test.step('upload the clean file', async () => {
      await app.upload.upload(FILES.customersClean)
    })
    await test.step('see the success message', async () => {
      await expect(app.upload.result()).toContainText(TEXTS.runSucceeded)
      await expect(app.upload.result()).toContainText(TEXTS.cleanUploadSummary)
    })
    await test.step('find the run in Runs', async () => {
      await app.upload.viewRuns()
      await expect(app.runs.runRows()).toHaveCount(1)
      await expect(app.runs.runRows()).toContainText('customers-clean.csv')
      await expect(app.runs.runRows()).not.toContainText('with warnings')
    })
  })

  test('S6: upload a file with errors and find no run (AC-3.2, AC-5.2)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('open the Customer Import upload page', async () => {
      await app.pipelines.openUpload(PIPELINES.customerImport.name)
    })
    await test.step('upload the file with errors', async () => {
      await app.upload.upload(FILES.customersErrors)
    })
    await test.step('see the rejection', async () => {
      await expect(app.upload.result()).toContainText(TEXTS.rejectedTitle)
      await expect(app.upload.result()).toContainText(TEXTS.missingSignupDate)
    })
    await test.step('find no run in Runs', async () => {
      await app.header.goTo('Runs')
      await expect(app.runs.emptyMessage()).toHaveText(TEXTS.noRuns)
    })
  })

  test('S7: see four warnings in the modal and cancel (AC-4.1, AC-4.2)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('open the Customer Import upload page', async () => {
      await app.pipelines.openUpload(PIPELINES.customerImport.name)
    })
    await test.step('upload the file with warnings', async () => {
      await app.upload.upload(FILES.customersWarnings)
    })
    await test.step('see each warning with its row number', async () => {
      await expect(app.warnings.dialog()).toBeVisible()
      await expect(app.warnings.warnings()).toHaveText([
        ...TEXTS.customersWarnings,
      ])
    })
    await test.step('cancel', async () => {
      await app.warnings.cancel()
      await expect(app.warnings.dialog()).toBeHidden()
    })
    await test.step('find no run in Runs', async () => {
      await app.header.goTo('Runs')
      await expect(app.runs.emptyMessage()).toHaveText(TEXTS.noRuns)
    })
  })

  test('S8: run anyway and find the run in Runs (AC-4.3, AC-5.1)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('open the Sales Transactions upload page', async () => {
      await app.pipelines.openUpload(PIPELINES.salesTransactions.name)
    })
    await test.step('upload the file with warnings', async () => {
      await app.upload.upload(FILES.salesWarnings)
    })
    await test.step('choose Run anyway', async () => {
      await expect(app.warnings.dialog()).toBeVisible()
      await app.warnings.runAnyway()
      await expect(app.warnings.dialog()).toBeHidden()
    })
    await test.step('see the success message', async () => {
      await expect(app.upload.result()).toContainText(
        TEXTS.runSucceededWithWarnings,
      )
    })
    await test.step('find the run in Runs', async () => {
      await app.upload.viewRuns()
      await expect(app.runs.runRows()).toHaveCount(1)
      await expect(app.runs.runRows()).toContainText('sales-warnings.csv')
      await expect(app.runs.runRows()).toContainText(
        TEXTS.statusSucceededWithWarnings,
      )
    })
  })
})
