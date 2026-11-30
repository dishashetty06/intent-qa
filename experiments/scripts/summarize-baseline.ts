import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { RESULTS_DIR, VARIANTS } from './variants.ts'

// Turns the Playwright JSON reports in experiments/results/baseline/ into
// baseline-summary.csv (one row per variant, suite and scenario) and
// baseline-summary.md (tables for the report).

// The subset of Playwright's JSON report that this script reads.
interface ReportStep {
  title: string
  error?: unknown
  steps?: ReportStep[]
}
interface ReportResult {
  status: string
  errors: { message?: string }[]
  steps?: ReportStep[]
}
interface ReportTest {
  projectName: string
  results: ReportResult[]
}
interface ReportSpec {
  title: string
  tests: ReportTest[]
}
interface ReportSuite {
  specs?: ReportSpec[]
  suites?: ReportSuite[]
}
interface Report {
  suites: ReportSuite[]
}

interface Row {
  variant: string
  suite: string
  scenario: string
  runs: number
  passed: number
  failedStep: string
  errorKind: string
  locator: string
}

// agent-recorded holds the tests exported from passed agent runs. It covers
// only the scenarios that have such a run.
const SUITES = ['best-practice', 'legacy', 'agent-recorded'] as const
const BASELINE_DIR = join(RESULTS_DIR, 'baseline')

function stripAnsi(text: string): string {
  // Playwright colors its messages with ANSI escape codes.
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;]*m/g, '')
}

function scenarioId(specTitle: string): string {
  return specTitle.split(':')[0] ?? specTitle
}

function collectResults(
  suite: ReportSuite,
): { spec: string; test: ReportTest }[] {
  const own = (suite.specs ?? []).flatMap((spec) =>
    spec.tests.map((test) => ({ spec: spec.title, test })),
  )
  return [...own, ...(suite.suites ?? []).flatMap(collectResults)]
}

/** The deepest step that carries the error, or '' when no step does. */
function failedStep(steps: ReportStep[] | undefined): string {
  for (const step of steps ?? []) {
    if (step.error !== undefined) {
      return failedStep(step.steps) || step.title
    }
  }
  return ''
}

function errorKind(message: string): string {
  if (/strict mode violation/.test(message)) {
    return 'action: more than one element'
  }
  if (/^TimeoutError: locator\.\w+: Timeout/.test(message)) {
    return 'action: element not found'
  }
  if (/element\(s\) not found/.test(message)) {
    return 'assertion: element not found'
  }
  if (message.startsWith('Error: expect(')) {
    return 'assertion: wrong value'
  }
  return 'other'
}

function locatorOf(message: string): string {
  const match =
    /waiting for (.+)$/m.exec(message) ?? /Locator: (.+)$/m.exec(message)
  return match?.[1]?.trim() ?? ''
}

function summarizeVariant(variant: string): Row[] {
  const report = JSON.parse(
    readFileSync(join(BASELINE_DIR, `${variant}.json`), 'utf8'),
  ) as Report
  const rows = new Map<string, Row>()

  for (const { spec, test } of report.suites.flatMap(collectResults)) {
    const scenario = scenarioId(spec)
    const key = `${test.projectName}|${scenario}`
    const row = rows.get(key) ?? {
      variant,
      suite: test.projectName,
      scenario,
      runs: 0,
      passed: 0,
      failedStep: '',
      errorKind: '',
      locator: '',
    }
    for (const result of test.results) {
      row.runs += 1
      if (result.status === 'passed') {
        row.passed += 1
      } else if (row.errorKind === '') {
        const message = stripAnsi(result.errors[0]?.message ?? '')
        row.failedStep = failedStep(result.steps)
        row.errorKind = errorKind(message)
        row.locator = locatorOf(message)
      }
    }
    rows.set(key, row)
  }

  return [...rows.values()].sort(
    (a, b) =>
      a.suite.localeCompare(b.suite) || a.scenario.localeCompare(b.scenario),
  )
}

function csvField(value: string | number): string {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function toCsv(rows: Row[]): string {
  const header = [
    'variant',
    'suite',
    'scenario',
    'runs',
    'passed',
    'failed_step',
    'error_kind',
    'locator',
  ]
  const lines = rows.map((row) =>
    [
      row.variant,
      row.suite,
      row.scenario,
      row.runs,
      row.passed,
      row.failedStep,
      row.errorKind,
      row.locator,
    ]
      .map(csvField)
      .join(','),
  )
  return [header.join(','), ...lines].join('\n') + '\n'
}

function mdCell(text: string): string {
  return text.replaceAll('|', '\\|')
}

function toMarkdown(rows: Row[]): string {
  const variants = VARIANTS.map((variant) => variant.name)
  const scenarios = [...new Set(rows.map((row) => row.scenario))].sort()
  const find = (variant: string, suite: string, scenario: string) =>
    rows.find(
      (row) =>
        row.variant === variant &&
        row.suite === suite &&
        row.scenario === scenario,
    )
  const passes = (row: Row | undefined) =>
    row !== undefined && row.passed === row.runs

  // Each suite counts against the scenarios that it has a test for.
  const covered = (suite: string) =>
    scenarios.filter((s) =>
      rows.some((r) => r.suite === suite && r.scenario === s),
    )

  const passRate = variants.map((variant) => {
    const cells = SUITES.map((suite) => {
      const own = covered(suite)
      const passed = own.filter((s) => passes(find(variant, suite, s)))
      return `${String(passed.length)} of ${String(own.length)}`
    })
    return `| ${variant} | ${cells.join(' | ')} |`
  })

  const matrix = variants.flatMap((variant) =>
    SUITES.map((suite) => {
      const cells = scenarios.map((s) => {
        const row = find(variant, suite, s)
        if (row === undefined) {
          return '-'
        }
        return passes(row) ? 'pass' : 'FAIL'
      })
      return `| ${variant} | ${suite} | ${cells.join(' | ')} |`
    }),
  )

  const failures = rows
    .filter((row) => row.passed < row.runs)
    .map(
      (row) =>
        `| ${row.variant} | ${row.suite} | ${row.scenario} | ${mdCell(row.failedStep)} | ${row.errorKind} | \`${mdCell(row.locator)}\` |`,
    )

  return [
    '# Baseline Results',
    '',
    'Generated by `pnpm experiment:summary` from the reports in `baseline/`. A scenario passes only if every run passed. V0 ran each test three times, the mutated variants once. The agent-recorded suite has a test only for the scenarios with a passed agent run; `-` marks the others.',
    '',
    '## Scenarios Passed',
    '',
    `| Variant | ${SUITES.join(' | ')} |`,
    `| ------- | ${SUITES.map(() => '---').join(' | ')} |`,
    ...passRate,
    '',
    '## Results per Scenario',
    '',
    `| Variant | Suite | ${scenarios.join(' | ')} |`,
    `| ------- | ----- | ${scenarios.map(() => '---').join(' | ')} |`,
    ...matrix,
    '',
    '## Failures',
    '',
    '| Variant | Suite | Scenario | Failed step | Error | Locator |',
    '| ------- | ----- | -------- | ----------- | ----- | ------- |',
    ...failures,
    '',
  ].join('\n')
}

const rows = VARIANTS.flatMap((variant) => summarizeVariant(variant.name))
writeFileSync(join(RESULTS_DIR, 'baseline-summary.csv'), toCsv(rows))
writeFileSync(join(RESULTS_DIR, 'baseline-summary.md'), toMarkdown(rows))
console.log(`Summarized ${String(rows.length)} rows into ${RESULTS_DIR}`)
