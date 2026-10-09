import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { loadAgentConfig } from '../agent/agent-config.ts'
import { loadIntentFile } from '../agent/intent-file.ts'
import { createOpenAiCompatibleModel } from '../agent/llm.ts'
import { runIntent, type RunStep } from '../agent/loop.ts'
import { describeAction } from '../agent/prompt.ts'

// Runs one intent against a target URL and saves the evidence:
//   pnpm agent:run --url http://localhost:5181 --intent experiments/intents/S1.json

const USAGE =
  'Usage: pnpm agent:run --url <target URL> --intent <intent file> [--out <folder>] [--headed]'
const FIXTURES_DIR = fileURLToPath(
  new URL('../../../target-app/fixtures/', import.meta.url),
)
const RUNS_DIR = fileURLToPath(new URL('../../runs/', import.meta.url))
const ACTION_TIMEOUT_MS = 5_000
/** Exit codes, so that scripts and CI can react to the verdict. */
const EXIT_CODES = { PASS: 0, FAIL: 1, BLOCKED: 2 } as const
const EXIT_USAGE = 64

// pnpm runs scripts in the package folder; paths are relative to where the
// command was typed.
const startDir = process.env.INIT_CWD ?? process.cwd()

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

function printStep(step: RunStep): void {
  const status = step.result.ok ? 'OK' : 'FAILED'
  console.log(
    `${String(step.index)}. ${describeAction(step.action)} -> ${status}: ${step.result.message} (${String(step.usage.totalTokens)} tokens)`,
  )
  console.log(`   thought: ${step.thought}`)
}

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    intent: { type: 'string' },
    out: { type: 'string' },
    headed: { type: 'boolean', default: false },
  },
})

if (values.url === undefined || values.intent === undefined) {
  console.error(USAGE)
  process.exit(EXIT_USAGE)
}

let config: ReturnType<typeof loadAgentConfig>
let intent: ReturnType<typeof loadIntentFile>
try {
  config = loadAgentConfig()
  intent = loadIntentFile(resolve(startDir, values.intent))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(EXIT_USAGE)
}

const outDir = values.out
  ? resolve(startDir, values.out)
  : join(RUNS_DIR, `${timestamp()}-${intent.id}`)
mkdirSync(outDir, { recursive: true })

console.log(`Intent ${intent.id}: ${intent.goal}`)
console.log(`Target: ${values.url}`)
console.log(`Model: ${config.model}\n`)

const browser = await chromium.launch({ headless: !values.headed })
try {
  const context = await browser.newContext()
  await context.tracing.start({ screenshots: true, snapshots: true })
  const page = await context.newPage()

  const report = await runIntent({
    page,
    model: createOpenAiCompatibleModel({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      ...(config.reasoningEffort
        ? { reasoningEffort: config.reasoningEffort }
        : {}),
    }),
    intent,
    targetUrl: values.url,
    executor: {
      fixturesDir: FIXTURES_DIR,
      secrets: config.secrets,
      actionTimeoutMs: ACTION_TIMEOUT_MS,
    },
    screenshotDir: outDir,
    onStep: printStep,
  })

  await context.tracing.stop({ path: join(outDir, 'trace.zip') })
  writeFileSync(
    join(outDir, 'report.json'),
    JSON.stringify({ id: intent.id, model: config.model, ...report }, null, 2),
  )

  console.log(`\n${report.verdict}: ${report.reason}`)
  for (const outcome of report.outcomes) {
    console.log(`   [${outcome.status}] ${outcome.text}`)
  }
  console.log(
    `${String(report.steps.length)} steps, ${String(report.usage.totalTokens)} tokens, ${(report.durationMs / 1_000).toFixed(1)} s`,
  )
  console.log(`Evidence: ${outDir}`)
  process.exitCode = EXIT_CODES[report.verdict]
} finally {
  await browser.close()
}
