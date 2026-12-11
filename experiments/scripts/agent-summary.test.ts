import { describe, expect, it } from 'vitest'
import {
  agentCsv,
  agentMarkdown,
  baselinePasses,
  groupTrials,
  stats,
} from './agent-summary.ts'
import type { TrialResult } from './agent-trials.ts'

function trial(
  variant: string,
  scenario: string,
  verdict: TrialResult['verdict'],
  tokens: number,
  model = 'openai/gpt-oss-120b',
): TrialResult {
  return {
    variant,
    scenario,
    repeat: 1,
    model,
    verdict,
    reason: verdict === 'PASS' ? 'All outcomes passed.' : 'Not seen, "Run"',
    steps: 4,
    failedSteps: verdict === 'PASS' ? 0 : 2,
    tokens,
    promptTokens: tokens - 500,
    invalidReplies: 0,
    durationMs: 10_000,
    outcomesPassed: verdict === 'PASS' ? 2 : 1,
    outcomes: 2,
    run: `run-${variant}-${scenario}`,
  }
}

const ORDER = ['V0-original', 'M4-retext']

const RESULTS = [
  trial('M4-retext', 'S1', 'PASS', 8_000),
  trial('V0-original', 'S1', 'PASS', 6_000),
  trial('V0-original', 'S2', 'FAIL', 10_000),
]

const BASELINE_CSV = [
  'variant,suite,scenario,runs,passed,failed_step,error_kind,locator',
  'V0-original,best-practice,S1,3,3,,,',
  'V0-original,best-practice,S2,3,2,,,',
  'V0-original,legacy,S1,3,3,,,',
  "M4-retext,best-practice,S1,1,0,sign in,not found,\"getByRole('button', { name: 'Sign in' })\"",
].join('\n')

describe('stats', () => {
  it('gives the mean and the sample standard deviation', () => {
    expect(stats([2, 4, 4, 4, 5, 5, 7, 9]).mean).toBe(5)
    expect(stats([2, 4, 4, 4, 5, 5, 7, 9]).sd).toBeCloseTo(2.138, 3)
    expect(stats([3])).toEqual({ mean: 3, sd: 0 })
    expect(stats([])).toEqual({ mean: 0, sd: 0 })
  })
})

describe('groupTrials', () => {
  it('groups by model and variant in the variant order', () => {
    const groups = groupTrials(RESULTS, ORDER)

    expect(groups.map((group) => group.variant)).toEqual([
      'V0-original',
      'M4-retext',
    ])
    expect(groups[0]).toMatchObject({
      runs: 2,
      passed: 1,
      tokens: { mean: 8_000 },
      failedSteps: 1,
    })
  })
})

describe('baselinePasses', () => {
  it('counts scenarios that passed every run', () => {
    const passes = baselinePasses(BASELINE_CSV)

    expect(passes.get('V0-original')?.get('best-practice')).toEqual({
      passed: 1,
      scenarios: 2,
    })
    expect(passes.get('M4-retext')?.get('best-practice')).toEqual({
      passed: 0,
      scenarios: 1,
    })
  })
})

describe('agentMarkdown', () => {
  it('puts the agent next to the baseline suites', () => {
    const markdown = agentMarkdown(RESULTS, ORDER, BASELINE_CSV)

    expect(markdown).toContain(
      '| V0-original | 1 of 2 | 1 of 1 | - | 1 of 2 (50 %) |',
    )
    expect(markdown).toContain(
      '| M4-retext | 0 of 1 | - | - | 1 of 1 (100 %) |',
    )
    expect(markdown).toContain('| V0-original | 1/1 | 0/1 |')
    expect(markdown).toContain(
      '| openai/gpt-oss-120b | V0-original | 2 | 8000 ± 2828 |',
    )
  })

  it('gives apps with other scenarios their own table', () => {
    const markdown = agentMarkdown(
      [...RESULTS, trial('todomvc-react', 'T1', 'PASS', 7_000)],
      [...ORDER, 'todomvc-react'],
      null,
    )

    expect(markdown).toContain('| Variant | S1 | S2 |')
    expect(markdown).toContain(
      '| Variant | T1 |\n| ------- | --- |\n| todomvc-react | 1/1 |',
    )
    expect(markdown).toContain('| todomvc-react | - | - | - | 1 of 1 (100 %) |')
  })

  it('has a column for each model', () => {
    const markdown = agentMarkdown(
      [...RESULTS, trial('V0-original', 'S1', 'FAIL', 9_000, 'small')],
      ORDER,
      null,
    )

    expect(markdown).toContain('agent openai/gpt-oss-120b | agent small |')
    expect(markdown).toContain('## Runs per Scenario: small')
  })
})

describe('agentCsv', () => {
  it('writes one row per run and quotes text with commas', () => {
    const csv = agentCsv(RESULTS).trim().split('\n')

    expect(csv).toHaveLength(4)
    expect(csv[0]).toMatch(/^model,variant,scenario,repeat,verdict,/)
    expect(csv[3]).toContain('"Not seen, ""Run"""')
  })
})
