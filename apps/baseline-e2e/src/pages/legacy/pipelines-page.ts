import type { Locator, Page } from '@playwright/test'
import type { PipelinesPage } from '../types.ts'

export class LegacyPipelinesPage implements PipelinesPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.locator('main h1') // structure
  }

  requiredColumn(pipelineName: string, column: string): Locator {
    // text + structure
    return this.#page.locator(
      `xpath=//h2[text()="${pipelineName}"]/ancestor::li//tbody/tr/td[1][text()="${column}"]`,
    )
  }

  async openUpload(pipelineName: string): Promise<void> {
    // text + structure
    await this.#page
      .locator(`xpath=//h2[text()="${pipelineName}"]/ancestor::li//a`)
      .click()
  }
}
