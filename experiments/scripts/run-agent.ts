import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import {
  isApiFailure,
  planTrials,
  toTrialResult,
  trialPath,
  type AgentReport,
} from './agent-trials.ts'
import { startPreview, waitForServer } from './preview.ts'
import {
  pnpmExecutable,
  REPO_ROOT,
  RESULTS_DIR,
  variantsNamed,
  VARIANTS_DIR,
} from './variants.ts'

// Runs the agent on the built variants and saves one result per run in
// experiments/results/agent/<model>/<variant>/<scenario>-r<n>.json:
//   pnpm experiment:agent --model openai/gpt-oss-120b [--variant M4-retext]
//     [--scenario S1] [--repeats 3] [--max-runs 10]
// Runs that already have a result are skipped, so the same command continues
// a stopped experiment. It stops when the model API fails, for example when
// the free tier's daily tokens are used up. Run it again the next day.

const USAGE =
  'Usage: pnpm experiment:agent [--model <model>] [--variant <name> ...] [--scenario <id> ...] [--repeats <n>] [--max-runs <n>]'
const PORT = 5191
const TARGET_URL = `http://localhost:${String(PORT)}`
const INTENTS_DIR = join(REPO_ROOT, 'experiments', 'intents')
const RUNS_DIR = join(REPO_ROOT, 'apps', 'orchestrator', 'runs')
const OUT_DIR = join(RESULTS_DIR, 'agent')
/** Exit code when the model API stopped the experiment. */
const EXIT_API_FAILED = 3

function positiveInteger(text: string | undefined, fallback: number): number {
  if (text === undefined) {
    return fallback
  }
  const value = Number(text)
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Expected a whole number of at least 1, got ${text}.`)
  }
  return value
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

let options
try {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      model: { type: 'string' },
      variant: { type: 'string', multiple: true },
      scenario: { type: 'string', multiple: true },
      repeats: { type: 'string' },
      'max-runs': { type: 'string' },
    },
  })
  const known = readdirSync(INTENTS_DIR)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort()
  const scenarios = values.scenario ?? known
  const unknown = scenarios.filter((id) => !known.includes(id))
  if (unknown.length > 0) {
    throw new Error(`Unknown scenario ${unknown.join(', ')}.`)
  }
  options = {
    // The orchestrator reads .env, where LLM_MODEL sets the default.
    model: values.model ?? process.env.LLM_MODEL ?? 'openai/gpt-oss-20b',
    variants: variantsNamed(values.variant ?? []),
    scenarios,
    repeats: positiveInteger(values.repeats, 1),
    maxRuns: positiveInteger(values['max-runs'], Number.MAX_SAFE_INTEGER),
  }
} catch (error) {
  console.error(
    `${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`,
  )
  process.exit(64)
}

const { model, scenarios, repeats } = options
const trials = planTrials(
  options.variants.map((variant) => variant.name),
  scenarios,
  repeats,
  (trial) => existsSync(trialPath(OUT_DIR, model, trial)),
).slice(0, options.maxRuns)

console.log(`Model ${model}: ${String(trials.length)} runs to do.`)

let finished = 0
for (const variant of options.variants) {
  const todo = trials.filter((trial) => trial.variant === variant.name)
  if (todo.length === 0) {
    continue
  }
  const distDir = join(VARIANTS_DIR, variant.name)
  if (!existsSync(distDir)) {
    throw new Error(
      `Missing build for ${variant.name}. Run \`pnpm experiment:variants\` first.`,
    )
  }

  console.log(`\n=== ${variant.name}`)
  const server = startPreview(distDir, PORT)
  try {
    await waitForServer(TARGET_URL)
    for (const trial of todo) {
      const run = `${timestamp()}-${variant.name}-${trial.scenario}`
      const runDir = join(RUNS_DIR, run)
      console.log(
        `\n--- ${trial.scenario}, run ${String(trial.repeat)} of ${String(repeats)} (${run})`,
      )
      spawnSync(
        pnpmExecutable(),
        [
          'agent:run',
          '--url',
          TARGET_URL,
          '--intent',
          join(INTENTS_DIR, `${trial.scenario}.json`),
          '--out',
          runDir,
        ],
        {
          cwd: REPO_ROOT,
          stdio: 'inherit',
          // An environment variable wins over .env, so this picks the model.
          env: { ...process.env, LLM_MODEL: model },
        },
      )

      const reportFile = join(runDir, 'report.json')
      if (!existsSync(reportFile)) {
        throw new Error(`The run wrote no report: ${reportFile}`)
      }
      const report = JSON.parse(readFileSync(reportFile, 'utf8')) as AgentReport
      if (isApiFailure(report)) {
        console.error(
          `\nStopped: ${report.reason}\nThis run is not saved. Run the same command again later to continue.`,
        )
        process.exitCode = EXIT_API_FAILED
        break
      }

      const file = trialPath(OUT_DIR, model, trial)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(
        file,
        JSON.stringify(toTrialResult(trial, model, run, report), null, 2) +
          '\n',
      )
      finished += 1
    }
  } finally {
    server.kill()
  }
  if (process.exitCode === EXIT_API_FAILED) {
    break
  }
}

console.log(
  `\nSaved ${String(finished)} of ${String(trials.length)} runs in ${OUT_DIR}`,
)
