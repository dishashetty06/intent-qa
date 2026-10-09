import { expect, test } from './fixtures.ts'
import type { AppPages } from './pages/types.ts'
import { CREDENTIALS, TEXTS } from './scenario-data.ts'

/** Shared opening steps: sign in as the demo analyst and land on Pipelines. */
export async function signInAsAnalyst(app: AppPages): Promise<void> {
  await test.step('open the login page', async () => {
    await app.login.open()
  })
  await test.step('sign in as the analyst', async () => {
    await app.login.signIn(CREDENTIALS.email, CREDENTIALS.password)
  })
  await test.step('land on the Pipelines page', async () => {
    await expect(app.pipelines.heading()).toHaveText(TEXTS.pipelinesHeading)
  })
}
