import type { Locator, Page } from '@playwright/test'
import type { AppHeader, Section } from '../types.ts'

const SECTION_PATHS: Record<Section, string> = {
  Pipelines: '/pipelines',
  Runs: '/runs',
}

export class LegacyAppHeader implements AppHeader {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async goTo(section: Section): Promise<void> {
    await this.#page
      .locator(`nav a[href="${SECTION_PATHS[section]}"]`) // structure + attribute
      .click()
  }

  signedInEmail(): Locator {
    return this.#page.locator('header span.text-muted-foreground') // structure + class
  }

  async signOut(): Promise<void> {
    await this.#page.locator('header button').click() // structure
  }
}
