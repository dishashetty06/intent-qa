import type { Locator, Page } from '@playwright/test'
import type { WarningsDialog } from '../types.ts'

export class BestPracticeWarningsDialog implements WarningsDialog {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  dialog(): Locator {
    return this.#page.getByRole('alertdialog', { name: 'Pipeline warnings' })
  }

  warnings(): Locator {
    return this.dialog()
      .getByRole('list', { name: 'Warnings' })
      .getByRole('listitem')
  }

  async cancel(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Cancel' }).click()
  }

  async runAnyway(): Promise<void> {
    await this.dialog().getByRole('button', { name: 'Run anyway' }).click()
  }
}
