import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { toPlaywrightSpec } from '../record/export-spec.ts'
import { recordRun, savedReportSchema } from '../record/recording.ts'

// Turns passed agent runs into Playwright tests that need no model:
//   pnpm agent:record --run apps/orchestrator/runs/<run folder> [--run ...]
// Each test goes to apps/baseline-e2e/recorded/<scenario>.spec.ts, where the
// baseline runner runs it as the agent-recorded suite.

const USAGE =
  'Usage: pnpm agent:record --run <run folder> [--run <run folder> ...] [--out-dir <folder>]'
const EXIT_USAGE = 64

const FIXTURES_DIR = fileURLToPath(
  new URL('../../../target-app/fixtures/', import.meta.url),
)
const DEFAULT_OUT_DIR = fileURLToPath(
  new URL('../../../baseline-e2e/recorded/', import.meta.url),
)

// pnpm runs scripts in the package folder; paths are relative to where the
// command was typed.
const startDir = process.env.INIT_CWD ?? process.cwd()

let runs: string[]
let outDir: string
try {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      run: { type: 'string', multiple: true },
      'out-dir': { type: 'string' },
    },
  })
  runs = values.run ?? []
  outDir = resolve(startDir, values['out-dir'] ?? DEFAULT_OUT_DIR)
  if (runs.length === 0) {
    throw new Error('Give at least one --run <run folder>.')
  }
} catch (error) {
  console.error(
    `${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`,
  )
  process.exit(EXIT_USAGE)
}

// A path such as "../../target-app/fixtures/", as a URL relative to the spec.
const fixturesPath = relative(outDir, FIXTURES_DIR)
  .replaceAll('\\', '/')
  .replace(/\/?$/, '/')

mkdirSync(outDir, { recursive: true })
let failures = 0

for (const run of runs) {
  const runDir = resolve(startDir, run)
  const name = basename(runDir)
  try {
    const raw: unknown = JSON.parse(
      readFileSync(join(runDir, 'report.json'), 'utf8'),
    )
    const result = recordRun(savedReportSchema.parse(raw), name)
    if (!result.ok) {
      throw new Error(result.error)
    }
    const { recording } = result
    const file = join(outDir, `${recording.id}.spec.ts`)
    writeFileSync(file, toPlaywrightSpec(recording, { fixturesPath }))
    console.log(
      `${name}: recorded ${String(recording.steps.length)} steps -> ${relative(startDir, file)}`,
    )
  } catch (error) {
    failures += 1
    const message = error instanceof Error ? error.message : String(error)
    console.error(`${name}: not recorded. ${message}`)
  }
}

process.exitCode = failures === 0 ? 0 : 1
