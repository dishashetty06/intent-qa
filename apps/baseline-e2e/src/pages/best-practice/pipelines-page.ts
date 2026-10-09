import type { Locator, Page } from '@playwright/test'
import type { PipelinesPage } from '../types.ts'

export class BestPracticePipelinesPage implements PipelinesPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.getByRole('heading', { level: 1 })
  }

  requiredColumn(pipelineName: string, column: string): Locator {
    return this.#pipeline(pipelineName)
      .getByRole('table', { name: 'Required columns' })
      .getByRole('cell', { name: column, exact: true })
  }

  async openUpload(pipelineName: string): Promise<void> {
    await this.#pipeline(pipelineName)
      .getByRole('link', { name: 'Upload data' })
      .click()
  }

  #pipeline(name: string): Locator {
    return this.#page.getByRole('listitem').filter({
      has: this.#page.getByRole('heading', { level: 2, name }),
    })
  }
}
