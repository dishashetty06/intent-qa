import { test as base } from '@playwright/test'
import type { LocatorStyleOptions } from './locator-style.ts'
import { createPages } from './pages/index.ts'
import type { AppPages } from './pages/types.ts'

/**
 * `locatorStyle` is set per project in playwright.config.ts. Each test gets
 * the page objects for that style as `app`.
 */
export const test = base.extend<LocatorStyleOptions & { app: AppPages }>({
  locatorStyle: ['best-practice', { option: true }],
  app: async ({ page, locatorStyle }, use) => {
    await use(createPages(page, locatorStyle))
  },
})

export { expect } from '@playwright/test'
