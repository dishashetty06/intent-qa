import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'
import type { LocatorStyleOptions } from './src/locator-style.ts'

const PREVIEW_PORT = 5182

// The agent-recorded suite reads secrets such as SECRET_PASSWORD from the root
// .env, the same file that the agent uses.
const ROOT_ENV = fileURLToPath(new URL('../../.env', import.meta.url))
if (existsSync(ROOT_ENV)) {
  process.loadEnvFile(ROOT_ENV)
}

// Set TARGET_URL to test an already running app, such as a mutated variant.
// Without it, Playwright builds the target app and serves the production build.
const externalTargetUrl = process.env.TARGET_URL
const targetUrl =
  externalTargetUrl ?? `http://localhost:${String(PREVIEW_PORT)}`

export default defineConfig<LocatorStyleOptions>({
  testDir: './tests',
  // One worker and no retries: runs repeat in a fixed order, and a failure is
  // reported instead of hidden. The experiment measures failures.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  outputDir: './results/artifacts',
  reporter: [['list'], ['json', { outputFile: './results/report.json' }]],

  use: {
    ...devices['Desktop Chrome'],
    baseURL: targetUrl,
    actionTimeout: 5_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'best-practice', use: { locatorStyle: 'best-practice' } },
    { name: 'legacy', use: { locatorStyle: 'legacy' } },
    // Tests exported from passed agent runs by `pnpm agent:record`.
    { name: 'agent-recorded', testDir: './recorded' },
  ],

  webServer: externalTargetUrl
    ? undefined
    : {
        command: `pnpm --filter @intentqa/target-app build && pnpm --filter @intentqa/target-app preview --port ${String(PREVIEW_PORT)} --strictPort`,
        url: targetUrl,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
})
