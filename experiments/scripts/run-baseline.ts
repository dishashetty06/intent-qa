import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  pnpmExecutable,
  REPO_ROOT,
  RESULTS_DIR,
  selectVariants,
  VARIANTS_DIR,
} from './variants.ts'

// Runs the baseline suites against every built variant, or those named with
// --variant, and saves one Playwright JSON report per variant in
// experiments/results/baseline/. Build the variants first with
// `pnpm experiment:variants`.

const PORT = 5190
const TARGET_URL = `http://localhost:${String(PORT)}`
const TARGET_APP_DIR = join(REPO_ROOT, 'apps', 'target-app')
const VITE_BIN = join(TARGET_APP_DIR, 'node_modules', 'vite', 'bin', 'vite.js')
const REPORT = join(REPO_ROOT, 'apps', 'baseline-e2e', 'results', 'report.json')
const OUT_DIR = join(RESULTS_DIR, 'baseline')

// V0 repeats to show that the suites themselves are not flaky (plan §7).
const CONTROL_REPEATS = 3

function startPreview(distDir: string): ChildProcess {
  // Started with Node directly, so that kill() stops the server itself.
  return spawn(
    process.execPath,
    [
      VITE_BIN,
      'preview',
      '--outDir',
      distDir,
      '--port',
      String(PORT),
      '--strictPort',
    ],
    { cwd: TARGET_APP_DIR, stdio: 'ignore' },
  )
}

async function waitForServer(timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(TARGET_URL)
      if (response.ok) {
        return
      }
    } catch {
      // Not listening yet.
    }
    await sleep(250)
  }
  throw new Error(`The preview server did not start on ${TARGET_URL}`)
}

/** Runs the suites. Failing tests are results here, not errors. */
function runSuites(repeats: number): number | null {
  const result = spawnSync(
    pnpmExecutable(),
    [
      '--filter',
      '@intentqa/baseline-e2e',
      'e2e',
      `--repeat-each=${String(repeats)}`,
    ],
    { cwd: REPO_ROOT, stdio: 'inherit', env: { ...process.env, TARGET_URL } },
  )
  return result.status
}

mkdirSync(OUT_DIR, { recursive: true })

for (const variant of selectVariants(process.argv.slice(2))) {
  const distDir = join(VARIANTS_DIR, variant.name)
  if (!existsSync(distDir)) {
    throw new Error(
      `Missing build for ${variant.name}. Run \`pnpm experiment:variants\` first.`,
    )
  }

  console.log(`\n=== ${variant.name}`)
  const server = startPreview(distDir)
  try {
    await waitForServer()
    const repeats = variant.patch === null ? CONTROL_REPEATS : 1
    const status = runSuites(repeats)
    copyFileSync(REPORT, join(OUT_DIR, `${variant.name}.json`))
    console.log(
      `Saved ${variant.name}.json (Playwright exit code ${String(status)})`,
    )
  } finally {
    server.kill()
  }
}
