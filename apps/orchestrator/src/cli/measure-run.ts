import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { secretsFromEnv } from '../agent/agent-config.ts'
import {
  measurePage,
  sizeReport,
  type MeasuredState,
} from '../measure/observation-size.ts'
import { visitRecordedStates } from '../record/visit-states.ts'
import { readReplayArgs, type ReplayArgs } from './replay-args.ts'

// Measures how many tokens each view of the page costs: full HTML, cleaned
// HTML, the accessibility tree and the visible text. It replays the recorded
// tests with no model and measures the page before each step:
//   pnpm agent:measure --url http://localhost:5181

const USAGE =
  'Usage: pnpm agent:measure --url <target URL> [--recording <recording .json> ...] [--out <folder>]'
const EXIT_USAGE = 64
const ACTION_TIMEOUT_MS = 5_000

const FIXTURES_DIR = fileURLToPath(
  new URL('../../../target-app/fixtures/', import.meta.url),
)
const RESULTS_DIR = fileURLToPath(
  new URL('../../../../experiments/results/observation-size/', import.meta.url),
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
  visited = await visitRecordedStates<MeasuredState>({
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
      sizes: await measurePage(page),
    }),
  })
} finally {
  await browser.close()
}

// A partial replay would measure fewer states than the agent sees.
for (const { id, reason } of visited.skipped) {
  console.error(`${id}: skipped, the replay did not pass. ${reason}`)
}
const { scenarios } = visited
for (const { id, states } of scenarios) {
  const tree = states.reduce((sum, state) => sum + state.sizes.tree.tokens, 0)
  const html = states.reduce((sum, state) => sum + state.sizes.html.tokens, 0)
  console.log(
    `${id}: ${String(states.length)} states, ${String(tree)} tree tokens, ${String(html)} HTML tokens`,
  )
}

if (scenarios.length === 0) {
  console.error('No recording replayed, so nothing was measured.')
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })
const json = join(outDir, 'observation-size.json')
const markdown = join(outDir, 'observation-size.md')
writeFileSync(
  json,
  JSON.stringify({ targetUrl: url, scenarios }, null, 2) + '\n',
)
writeFileSync(markdown, sizeReport(scenarios, url))
console.log(`\nSaved ${relative(startDir, markdown)} and observation-size.json`)
