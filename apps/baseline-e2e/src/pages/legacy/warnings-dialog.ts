import type { Locator, Page } from '@playwright/test'
import type { WarningsDialog } from '../types.ts'

export class LegacyWarningsDialog implements WarningsDialog {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  dialog(): Locator {
    return this.#page.locator('div[role="alertdialog"]') // attribute
  }

  warnings(): Locator {
    return this.#page.locator('div[role="alertdialog"] ul > li') // attribute + structure
  }

  async cancel(): Promise<void> {
    await this.#page.locator('xpath=//button[text()="Cancel"]').click() // text
  }

  async runAnyway(): Promise<void> {
    await this.#page.locator('xpath=//button[text()="Run anyway"]').click() // text
  }
}
