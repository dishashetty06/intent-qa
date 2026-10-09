import type { Locator, Page } from '@playwright/test'
import type { LoginPage } from '../types.ts'

export class LegacyLoginPage implements LoginPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async open(): Promise<void> {
    await this.#page.goto('/login')
  }

  heading(): Locator {
    return this.#page.locator('main h1') // structure
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.#page.locator('#login-email').fill(email) // id
    await this.#page.locator('#login-password').fill(password) // id
    await this.#page.locator('button[type="submit"]').click() // attribute
  }

  errorMessage(): Locator {
    return this.#page.locator('form > div.text-destructive') // structure + class
  }
}
