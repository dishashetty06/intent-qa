import type { Locator, Page } from '@playwright/test'
import type { AppHeader, Section } from '../types.ts'

export class BestPracticeAppHeader implements AppHeader {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async goTo(section: Section): Promise<void> {
    await this.#page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: section })
      .click()
  }

  signedInEmail(): Locator {
    // Plain text with no role or label: the test ID is the recommended fallback.
    return this.#page.getByTestId('signed-in-email')
  }

  async signOut(): Promise<void> {
    await this.#page.getByRole('button', { name: 'Sign out' }).click()
  }
}
