import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { secretsFromEnv } from '../agent/agent-config.ts'
import { modelFromEnv } from '../agent/model-from-env.ts'
import type { RunStep } from '../agent/loop.ts'
import { replayWithHeal } from '../record/heal.ts'
import type { ReplayStep } from '../record/replay.ts'
import { loadRecording, saveRecording } from '../record/save.ts'
import { describeAgentStep } from '../runs/describe-step.ts'

// Runs a recorded test. It replays the steps with no model calls. When a step
// fails, the agent takes over from that step and the repaired test is saved:
//   pnpm agent:heal --url http://localhost:5181 --recording apps/baseline-e2e/recorded/S1.json
// Without LLM_API_KEY, or with --replay-only, it only replays and calls no
// model.

const USAGE =
  'Usage: pnpm agent:heal --url <target URL> --recording <recording .json> [--out <folder>] [--headed] [--replay-only]'
const EXIT_CODES = { PASS: 0, FAIL: 1, BLOCKED: 2 } as const
const EXIT_USAGE = 64
const ACTION_TIMEOUT_MS = 5_000

const FIXTURES_DIR = fileURLToPath(
  new URL('../../../target-app/fixtures/', import.meta.url),
)
const RUNS_DIR = fileURLToPath(new URL('../../runs/', import.meta.url))

// pnpm runs scripts in the package folder; paths are relative to where the
// command was typed.
const startDir = process.env.INIT_CWD ?? process.cwd()

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`)
  process.exit(EXIT_USAGE)
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

function printReplayStep(step: ReplayStep): void {
  const status = step.result.ok ? 'OK' : 'FAILED'
  console.log(
    `replay ${String(step.index)}. ${step.description} -> ${status}: ${step.result.message}`,
  )
}

function printAgentStep(step: RunStep): void {
  const status = step.result.ok ? 'OK' : 'FAILED'
  console.log(
    `agent ${String(step.index)}. ${describeAgentStep(step.action, step.snapshot)} -> ${status}: ${step.result.message} (${String(step.usage.totalTokens)} tokens)`,
  )
  console.log(`   thought: ${step.thought}`)
}

let values
try {
  ;({ values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      url: { type: 'string' },
      recording: { type: 'string' },
      out: { type: 'string' },
      headed: { type: 'boolean', default: false },
      'replay-only': { type: 'boolean', default: false },
    },
  }))
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
const { url, out, headed } = values
if (url === undefined || !URL.canParse(url)) {
  fail('--url <target URL> is required.')
}
if (values.recording === undefined) {
  fail('--recording <recording .json> is required.')
}

let recording
try {
  recording = loadRecording(resolve(startDir, values.recording))
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}

// The model is only needed when a replayed step fails.
const named = values['replay-only'] ? null : modelFromEnv()
if (named === null) {
  console.log(
    values['replay-only']
      ? 'Replay only (--replay-only): no model is called.\n'
      : 'No model is set (LLM_API_KEY), so this run only replays.\n',
  )
}

const runName = `${timestamp()}-heal-${recording.id}`
const outDir = out ? resolve(startDir, out) : join(RUNS_DIR, runName)
mkdirSync(outDir, { recursive: true })

console.log(`Recording ${recording.id}: ${recording.goal}`)
console.log(`Target: ${url}\n`)

const browser = await chromium.launch({ headless: !headed })
try {
  const context = await browser.newContext()
  await context.tracing.start({ screenshots: true, snapshots: true })
  const page = await context.newPage()

  const report = await replayWithHeal({
    page,
    recording,
    targetUrl: url,
    executor: {
      fixturesDir: FIXTURES_DIR,
      secrets: secretsFromEnv(process.env),
      actionTimeoutMs: ACTION_TIMEOUT_MS,
    },
    screenshotDir: outDir,
    onStep: printReplayStep,
    model: named?.model ?? null,
    run: runName,
    modelName: named?.name ?? 'none',
    onAgentStep: printAgentStep,
  })

  await context.tracing.stop({ path: join(outDir, 'trace.zip') })
  writeFileSync(
    join(outDir, 'report.json'),
    JSON.stringify(
      {
        ...report,
        targetUrl: url,
        model: named?.name ?? 'none',
        goal: recording.goal,
        expectedOutcomes: recording.expectedOutcomes,
      },
      null,
      2,
    ),
  )

  console.log(`\n${report.verdict} (${report.mode}): ${report.reason}`)
  console.log(
    `${String(report.usage.totalTokens)} tokens, ${(report.durationMs / 1_000).toFixed(1)} s`,
  )
  if (report.healed !== null) {
    const files = saveRecording(report.healed, outDir, FIXTURES_DIR)
    console.log(
      `Healed test: ${relative(startDir, files.spec)}. Copy it and its .json to apps/baseline-e2e/recorded/ to keep it.`,
    )
  }
  console.log(`Evidence: ${outDir}`)
  process.exitCode = EXIT_CODES[report.verdict]
} finally {
  await browser.close()
}
