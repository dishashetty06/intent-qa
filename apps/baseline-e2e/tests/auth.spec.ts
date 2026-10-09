import { expect, test } from '../src/fixtures.ts'
import { CREDENTIALS, TEXTS, WRONG_PASSWORD } from '../src/scenario-data.ts'
import { signInAsAnalyst } from '../src/steps.ts'

test.describe('Sign in and out', () => {
  test('S1: sign in with valid credentials and land on Pipelines (AC-1.1)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('see the signed-in email in the header', async () => {
      await expect(app.header.signedInEmail()).toHaveText(CREDENTIALS.email)
    })
  })

  test('S2: sign in with a wrong password and see the error (AC-1.2)', async ({
    app,
  }) => {
    await test.step('open the login page', async () => {
      await app.login.open()
    })
    await test.step('sign in with a wrong password', async () => {
      await app.login.signIn(CREDENTIALS.email, WRONG_PASSWORD)
    })
    await test.step('see the error and stay on the login page', async () => {
      await expect(app.login.errorMessage()).toHaveText(
        TEXTS.invalidCredentials,
      )
      await expect(app.login.heading()).toHaveText(TEXTS.signInHeading)
    })
  })

  test('S3: sign out and return to the login page (AC-1.5)', async ({
    app,
  }) => {
    await signInAsAnalyst(app)

    await test.step('sign out', async () => {
      await app.header.signOut()
    })
    await test.step('see the login page', async () => {
      await expect(app.login.heading()).toHaveText(TEXTS.signInHeading)
    })
  })
})
