import type { Locator, Page } from '@playwright/test'
import type { UploadPage } from '../types.ts'

export class LegacyUploadPage implements UploadPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.locator('main h1') // structure
  }

  async upload(filePath: string): Promise<void> {
    await this.#page.locator('#upload-file').setInputFiles(filePath) // id
    await this.#page.locator('button[type="submit"]').click() // attribute
  }

  result(): Locator {
    return this.#page.locator('form ~ div') // structure
  }

  async viewRuns(): Promise<void> {
    await this.#page.locator('xpath=//a[text()="View runs"]').click() // text
  }
}
