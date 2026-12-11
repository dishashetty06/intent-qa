import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { secretsFromEnv } from '../agent/agent-config.ts'
import {
  auditMarkdown,
  summarizeIssues,
  type AuditedState,
} from '../audit/audit-report.ts'
import { auditPage } from '../audit/page-audit.ts'
import { visitRecordedStates } from '../record/visit-states.ts'
import { readReplayArgs, type ReplayArgs } from './replay-args.ts'

// Audits the accessibility of every page state the agent saw. It replays the
// recorded tests with no model and, before each step, runs axe-core and the
// tree rules on the page:
//   pnpm agent:audit --url http://localhost:5181

const USAGE =
  'Usage: pnpm agent:audit --url <target URL> [--recording <recording .json> ...] [--out <folder>]'
const EXIT_USAGE = 64
const ACTION_TIMEOUT_MS = 5_000

const FIXTURES_DIR = fileURLToPath(
  new URL('../../../target-app/fixtures/', import.meta.url),
)
const RESULTS_DIR = fileURLToPath(
  new URL('../../../../experiments/results/accessibility/', import.meta.url),
)

const startDir = process.env.INIT_CWD ?? process.cwd()

let args: ReplayArgs
try {
  args = readReplayArgs(process.argv.slice(2), startDir)
} catch (error) {
  console.error(
    `${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`,
  )
  process.exit(EXIT_USAGE)
}
const { url, recordings } = args
const outDir = args.out ?? RESULTS_DIR

const browser = await chromium.launch()
let visited
try {
  visited = await visitRecordedStates<AuditedState>({
    browser,
    recordings,
    targetUrl: url,
    executor: {
      fixturesDir: FIXTURES_DIR,
      secrets: secretsFromEnv(process.env),
      actionTimeoutMs: ACTION_TIMEOUT_MS,
    },
    visit: async (page, label) => ({
      label,
      url: page.url(),
      issues: await auditPage(page),
    }),
  })
} finally {
  await browser.close()
}

// A replay that stopped early still shows the pages before the failure,
// which is often where the accessibility problem is.
const scenarios = [...visited.scenarios, ...visited.skipped]
for (const { id, states } of visited.scenarios) {
  const issues = summarizeIssues(states)
  console.log(
    `${id}: ${String(states.length)} states, ${String(issues.length)} issues`,
  )
}
for (const { id, states, reason } of visited.skipped) {
  console.error(
    `${id}: the replay stopped, so only ${String(states.length)} states were audited. ${reason}`,
  )
}

if (scenarios.every((scenario) => scenario.states.length === 0)) {
  console.error('No page was reached, so nothing was audited.')
  process.exit(1)
}

const states = scenarios.flatMap((scenario) => scenario.states)
mkdirSync(outDir, { recursive: true })
const json = join(outDir, 'accessibility.json')
const markdown = join(outDir, 'accessibility.md')
writeFileSync(
  json,
  JSON.stringify(
    {
      targetUrl: url,
      partial: visited.skipped.map(({ id, reason }) => ({ id, reason })),
      issues: summarizeIssues(states),
      scenarios,
    },
    null,
    2,
  ) + '\n',
)
writeFileSync(
  markdown,
  auditMarkdown(
    states,
    url,
    visited.skipped.map(({ id, reason }) => `${id}: ${reason}`),
  ),
)
console.log(`\nSaved ${relative(startDir, markdown)} and accessibility.json`)
