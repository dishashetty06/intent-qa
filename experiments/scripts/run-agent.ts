import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import {
  isApiFailure,
  planTrials,
  toTrialResult,
  trialPath,
  type AgentReport,
  type Trial,
} from './agent-trials.ts'
import { startPreview, waitForServer } from './preview.ts'
import { intentIds, targetsNamed } from './targets.ts'
import { pnpmExecutable, REPO_ROOT, RESULTS_DIR } from './variants.ts'

// Runs the agent on the built variants, or on the open-source apps named with
// --variant (such as todomvc-react), and saves one result per run in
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
  const targets = targetsNamed(values.variant ?? [])
  // Each target runs its own intents, or those named with --scenario.
  const known = new Set(
    targets.flatMap((target) => intentIds(target.intentsDir)),
  )
  const unknown = (values.scenario ?? []).filter((id) => !known.has(id))
  if (unknown.length > 0) {
    throw new Error(`Unknown scenario ${unknown.join(', ')}.`)
  }
  options = {
    // The orchestrator reads .env, where LLM_MODEL sets the default.
    model: values.model ?? process.env.LLM_MODEL ?? 'openai/gpt-oss-20b',
    targets,
    scenarios: values.scenario ?? null,
    repeats: positiveInteger(values.repeats, 1),
    maxRuns: positiveInteger(values['max-runs'], Number.MAX_SAFE_INTEGER),
  }
} catch (error) {
  console.error(
    `${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`,
  )
  process.exit(64)
}

const { model, repeats } = options
const done = (trial: Trial) => existsSync(trialPath(OUT_DIR, model, trial))
const trials = options.targets
  .flatMap((target) => {
    const ids = intentIds(target.intentsDir)
    const scenarios = options.scenarios?.filter((id) => ids.includes(id)) ?? ids
    return planTrials([target.name], scenarios, repeats, done)
  })
  .slice(0, options.maxRuns)

console.log(`Model ${model}: ${String(trials.length)} runs to do.`)

let finished = 0
for (const target of options.targets) {
  const todo = trials.filter((trial) => trial.variant === target.name)
  if (todo.length === 0) {
    continue
  }
  if (!existsSync(target.distDir)) {
    throw new Error(
      `Missing build for ${target.name}. Run \`${target.howToGet}\` first.`,
    )
  }

  console.log(`\n=== ${target.name}`)
  const server = startPreview(target.distDir, PORT)
  try {
    await waitForServer(TARGET_URL)
    for (const trial of todo) {
      const run = `${timestamp()}-${target.name}-${trial.scenario}`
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
          join(target.intentsDir, `${trial.scenario}.json`),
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
