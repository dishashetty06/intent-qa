import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { secretsFromEnv } from '../agent/agent-config.ts'
import {
  measurePage,
  sizeReport,
  type MeasuredState,
  type ScenarioSizes,
} from '../measure/observation-size.ts'
import { describeStep } from '../record/recording.ts'
import { replayRecording } from '../record/replay.ts'
import { loadRecording } from '../record/save.ts'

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
const RECORDED_DIR = fileURLToPath(
  new URL('../../../baseline-e2e/recorded/', import.meta.url),
)
const RESULTS_DIR = fileURLToPath(
  new URL('../../../../experiments/results/observation-size/', import.meta.url),
)

const startDir = process.env.INIT_CWD ?? process.cwd()

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`)
  process.exit(EXIT_USAGE)
}

let values
try {
  ;({ values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      url: { type: 'string' },
      recording: { type: 'string', multiple: true },
      out: { type: 'string' },
    },
  }))
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
const { url } = values
if (url === undefined || !URL.canParse(url)) {
  fail('--url <target URL> is required.')
}

const paths =
  values.recording?.map((path) => resolve(startDir, path)) ??
  readdirSync(RECORDED_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => join(RECORDED_DIR, name))
if (paths.length === 0) {
  fail(`No recordings found in ${RECORDED_DIR}.`)
}

let recordings
try {
  recordings = paths.map(loadRecording)
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}

const outDir = values.out ? resolve(startDir, values.out) : RESULTS_DIR
const scenarios: ScenarioSizes[] = []

const browser = await chromium.launch()
try {
  for (const recording of recordings) {
    const page = await browser.newPage()
    const states: MeasuredState[] = []
    const measure = async (label: string) => {
      states.push({ label, url: page.url(), sizes: await measurePage(page) })
    }

    const replay = await replayRecording({
      page,
      recording,
      targetUrl: url,
      executor: {
        fixturesDir: FIXTURES_DIR,
        secrets: secretsFromEnv(process.env),
        actionTimeoutMs: ACTION_TIMEOUT_MS,
      },
      beforeStep: async (index) => {
        const step = recording.steps[index - 1]
        await measure(
          `before step ${String(index)}${step ? `: ${describeStep(step)}` : ''}`,
        )
      },
    })
    if (replay.outcome !== 'passed') {
      // A partial replay would measure fewer states than the agent sees.
      console.error(
        `${recording.id}: skipped, the replay did not pass. ${replay.reason}`,
      )
      await page.close()
      continue
    }
    await measure('after the last step')
    await page.close()

    scenarios.push({ id: recording.id, goal: recording.goal, states })
    const tree = states.reduce((sum, state) => sum + state.sizes.tree.tokens, 0)
    const html = states.reduce((sum, state) => sum + state.sizes.html.tokens, 0)
    console.log(
      `${recording.id}: ${String(states.length)} states, ${String(tree)} tree tokens, ${String(html)} HTML tokens`,
    )
  }
} finally {
  await browser.close()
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
