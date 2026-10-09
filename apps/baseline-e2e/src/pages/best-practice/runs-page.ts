import type { Locator, Page } from '@playwright/test'
import type { RunsPage } from '../types.ts'

export class BestPracticeRunsPage implements RunsPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.getByRole('heading', { level: 1 })
  }

  runRows(): Locator {
    // Data rows are the rows that contain cells; the header row has none.
    return this.#page
      .getByRole('table')
      .getByRole('row')
      .filter({ has: this.#page.getByRole('cell') })
  }

  emptyMessage(): Locator {
    return this.#page.getByText('No runs yet')
  }
}
