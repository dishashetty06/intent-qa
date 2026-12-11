import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { agentCsv, agentMarkdown } from './agent-summary.ts'
import type { TrialResult } from './agent-trials.ts'
import { TARGETS } from './targets.ts'
import { RESULTS_DIR } from './variants.ts'

// Turns the agent's results in experiments/results/agent/ into
// agent-summary.csv (one row per run) and agent-summary.md (tables next to
// the baseline suites). Run `pnpm experiment:summary` first for the baseline.

const AGENT_DIR = join(RESULTS_DIR, 'agent')
const BASELINE_CSV = join(RESULTS_DIR, 'baseline-summary.csv')

const files = existsSync(AGENT_DIR)
  ? readdirSync(AGENT_DIR, { recursive: true, encoding: 'utf8' }).filter(
      (name) => name.endsWith('.json'),
    )
  : []
if (files.length === 0) {
  console.error(`No agent results in ${AGENT_DIR}. Run pnpm experiment:agent.`)
  process.exit(1)
}

const results = files
  .map(
    (name) =>
      JSON.parse(readFileSync(join(AGENT_DIR, name), 'utf8')) as TrialResult,
  )
  .sort(
    (a, b) =>
      a.model.localeCompare(b.model) ||
      a.variant.localeCompare(b.variant) ||
      a.scenario.localeCompare(b.scenario) ||
      a.repeat - b.repeat,
  )

const baseline = existsSync(BASELINE_CSV)
  ? readFileSync(BASELINE_CSV, 'utf8')
  : null
const order = TARGETS.map((target) => target.name)

writeFileSync(join(RESULTS_DIR, 'agent-summary.csv'), agentCsv(results))
writeFileSync(
  join(RESULTS_DIR, 'agent-summary.md'),
  agentMarkdown(results, order, baseline),
)
console.log(
  `Summarized ${String(results.length)} runs in agent-summary.md and agent-summary.csv`,
)
