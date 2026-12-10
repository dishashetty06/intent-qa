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

for (const { id, reason } of visited.skipped) {
  console.error(`${id}: skipped, the replay did not pass. ${reason}`)
}
const { scenarios } = visited
for (const { id, states } of scenarios) {
  const issues = summarizeIssues(states)
  console.log(
    `${id}: ${String(states.length)} states, ${String(issues.length)} issues`,
  )
}

if (scenarios.length === 0) {
  console.error('No recording replayed, so nothing was audited.')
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
      skipped: visited.skipped,
      issues: summarizeIssues(states),
      scenarios,
    },
    null,
    2,
  ) + '\n',
)
writeFileSync(markdown, auditMarkdown(states, url))
console.log(`\nSaved ${relative(startDir, markdown)} and accessibility.json`)
