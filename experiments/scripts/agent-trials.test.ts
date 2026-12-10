import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  isApiFailure,
  modelSlug,
  planTrials,
  toTrialResult,
  trialPath,
  type AgentReport,
} from './agent-trials.ts'

const REPORT: AgentReport = {
  verdict: 'PASS',
  reason: 'Every expected outcome passed.',
  steps: [
    { result: { ok: true } },
    { result: { ok: false } },
    { result: { ok: true } },
  ],
  usage: { promptTokens: 2_400, totalTokens: 3_000 },
  invalidReplies: 1,
  durationMs: 12_000,
  outcomes: [
    { text: 'Welcome', status: 'passed' },
    { text: 'analyst@example.com', status: 'passed' },
  ],
}

describe('modelSlug', () => {
  it('keeps the model name without its provider', () => {
    expect(modelSlug('openai/gpt-oss-120b')).toBe('gpt-oss-120b')
    expect(modelSlug('qwen/qwen3.8-27b')).toBe('qwen3.8-27b')
    expect(modelSlug('llama 3')).toBe('llama-3')
  })
})

describe('trialPath', () => {
  it('saves each trial under the model and the variant', () => {
    expect(
      trialPath('/results/agent', 'openai/gpt-oss-20b', {
        variant: 'M4-retext',
        scenario: 'S2',
        repeat: 3,
      }),
    ).toBe(join('/results/agent', 'gpt-oss-20b', 'M4-retext', 'S2-r3.json'))
  })
})

describe('planTrials', () => {
  it('runs all scenarios of a round before the next repeat', () => {
    const trials = planTrials(['V0', 'M1'], ['S1', 'S2'], 2, () => false)

    expect(
      trials.map((t) => `${t.variant}:${t.scenario}:${String(t.repeat)}`),
    ).toEqual([
      'V0:S1:1',
      'V0:S2:1',
      'V0:S1:2',
      'V0:S2:2',
      'M1:S1:1',
      'M1:S2:1',
      'M1:S1:2',
      'M1:S2:2',
    ])
  })

  it('skips the trials that already have a result', () => {
    const trials = planTrials(
      ['V0'],
      ['S1', 'S2'],
      1,
      (trial) => trial.scenario === 'S1',
    )

    expect(trials).toEqual([{ variant: 'V0', scenario: 'S2', repeat: 1 }])
  })
})

describe('isApiFailure', () => {
  it('finds a run that the model API stopped', () => {
    expect(
      isApiFailure({
        ...REPORT,
        verdict: 'BLOCKED',
        reason: 'The model API failed: Model API returned 429: rate limit',
      }),
    ).toBe(true)
  })

  it('keeps a run that a guardrail blocked', () => {
    expect(
      isApiFailure({
        ...REPORT,
        verdict: 'BLOCKED',
        reason: 'The step budget of 25 steps is used up.',
      }),
    ).toBe(false)
    expect(isApiFailure(REPORT)).toBe(false)
  })
})

describe('toTrialResult', () => {
  it('keeps the numbers that the summary needs', () => {
    expect(
      toTrialResult(
        { variant: 'V0', scenario: 'S1', repeat: 1 },
        'openai/gpt-oss-20b',
        'run-1',
        REPORT,
      ),
    ).toEqual({
      variant: 'V0',
      scenario: 'S1',
      repeat: 1,
      model: 'openai/gpt-oss-20b',
      verdict: 'PASS',
      reason: 'Every expected outcome passed.',
      steps: 3,
      failedSteps: 1,
      tokens: 3_000,
      promptTokens: 2_400,
      invalidReplies: 1,
      durationMs: 12_000,
      outcomesPassed: 2,
      outcomes: 2,
      run: 'run-1',
    })
  })
})
