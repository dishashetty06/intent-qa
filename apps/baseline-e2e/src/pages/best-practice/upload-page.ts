import type { Locator, Page } from '@playwright/test'
import type { UploadPage } from '../types.ts'

export class BestPracticeUploadPage implements UploadPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.getByRole('heading', { level: 1 })
  }

  async upload(filePath: string): Promise<void> {
    await this.#page.getByLabel('CSV file').setInputFiles(filePath)
    await this.#page
      .getByRole('button', { name: 'Upload', exact: true })
      .click()
  }

  result(): Locator {
    return this.#page.getByRole('alert')
  }

  async viewRuns(): Promise<void> {
    await this.#page.getByRole('link', { name: 'View runs' }).click()
  }
}
