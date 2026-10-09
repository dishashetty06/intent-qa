import type { Locator, Page } from '@playwright/test'
import type { RunsPage } from '../types.ts'

export class LegacyRunsPage implements RunsPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  heading(): Locator {
    return this.#page.locator('main h1') // structure
  }

  runRows(): Locator {
    return this.#page.locator('main table tbody tr') // structure
  }

  emptyMessage(): Locator {
    return this.#page.locator('main div.mt-6 > p') // structure + class
  }
}
