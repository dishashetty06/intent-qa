import type { Locator, Page } from '@playwright/test'
import type { LoginPage } from '../types.ts'

export class BestPracticeLoginPage implements LoginPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async open(): Promise<void> {
    await this.#page.goto('/login')
  }

  heading(): Locator {
    return this.#page.getByRole('heading', { level: 1 })
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.#page.getByLabel('Email').fill(email)
    await this.#page.getByLabel('Password').fill(password)
    await this.#page.getByRole('button', { name: 'Sign in' }).click()
  }

  errorMessage(): Locator {
    return this.#page.getByRole('alert')
  }
}
