import { expect, test } from '../src/fixtures.ts'
import { PIPELINES } from '../src/scenario-data.ts'
import { signInAsAnalyst } from '../src/steps.ts'

test.describe('Pipelines', () => {
  test('S4: see both pipelines with their required columns (AC-2.1)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    for (const pipeline of Object.values(PIPELINES)) {
      await test.step(`see the required columns of ${pipeline.name}`, async () => {
        for (const column of pipeline.requiredColumns) {
          await expect(
            app.pipelines.requiredColumn(pipeline.name, column),
          ).toBeVisible()
        }
      })
    }
  })
})
