import { describe, expect, it } from 'vitest'
import type { Issue, RunEvent, StepEvent } from './api.ts'
import {
  applyEvent,
  countByImpact,
  EMPTY_RUN,
  isRunning,
  outcomesOf,
  runStartedAt,
  takeoverAt,
  tokensSoFar,
} from './run-state.ts'

const STARTED: RunEvent = {
  type: 'started',
  run: {
    id: 'run-1',
    kind: 'recording',
    scenario: 'S2',
    goal: 'Sign in with a wrong password.',
    expectedOutcomes: ['Invalid email or password'],
    targetUrl: 'http://localhost:5181',
    model: 'openai/gpt-oss-20b',
  },
}

function step(source: StepEvent['source'], tokens?: number): RunEvent {
  return {
    type: 'step',
    step: {
      source,
      index: 1,
      description: 'fill textbox "Email"',
      ok: true,
      message: 'Filled.',
      durationMs: 10,
      ...(tokens === undefined ? {} : { tokens }),
    },
  }
}

function play(events: RunEvent[]) {
  return events.reduce(applyEvent, EMPTY_RUN)
}

describe('run state', () => {
  it('follows a run from start to verdict', () => {
    const running = play([STARTED, step('replay'), step('agent', 1200)])

    expect(isRunning(running)).toBe(true)
    expect(running.steps).toHaveLength(2)
    expect(tokensSoFar(running)).toBe(1200)
    expect(outcomesOf(running)).toEqual([
      { text: 'Invalid email or password', status: 'pending' },
    ])

    const done = applyEvent(running, {
      type: 'finished',
      verdict: 'PASS',
      reason: 'All outcomes seen.',
      outcomes: [{ text: 'Invalid email or password', status: 'passed' }],
      tokens: 1500,
      durationMs: 9000,
      healed: 'S2.spec.ts',
    })

    expect(isRunning(done)).toBe(false)
    expect(done.result).toMatchObject({ verdict: 'PASS', healed: 'S2.spec.ts' })
    expect(tokensSoFar(done)).toBe(1500)
    expect(outcomesOf(done)[0]?.status).toBe('passed')
  })

  it('stops running on an error', () => {
    const failed = play([STARTED, { type: 'error', message: 'no browser' }])

    expect(isRunning(failed)).toBe(false)
    expect(failed.error).toBe('no browser')
  })

  it('starts fresh when a new run starts', () => {
    expect(play([STARTED, step('replay'), STARTED]).steps).toEqual([])
  })

  it('finds where the agent took over from the replay', () => {
    const steps = play([
      STARTED,
      step('replay'),
      step('replay'),
      step('agent', 1),
      step('agent', 1),
    ]).steps

    expect(takeoverAt(steps)).toBe(2)
    expect(takeoverAt(steps.slice(0, 2))).toBe(-1)
    expect(takeoverAt(steps.slice(2))).toBe(-1)
  })
})

function issue(impact: Issue['impact']): Issue {
  return {
    source: 'axe',
    rule: 'label',
    impact,
    help: 'Form elements must have labels',
    element: '#email',
    pages: ['/login'],
  }
}

describe('accessibility', () => {
  it('keeps the latest audit of the run', () => {
    let state = applyEvent(EMPTY_RUN, STARTED)
    expect(state.accessibility).toBeNull()

    state = applyEvent(state, {
      type: 'accessibility',
      issues: [],
      states: 1,
    })
    state = applyEvent(state, {
      type: 'accessibility',
      issues: [issue('critical')],
      states: 2,
    })

    expect(state.accessibility).toEqual({
      issues: [issue('critical')],
      states: 2,
    })
    // A new run forgets the old audit.
    expect(applyEvent(state, STARTED).accessibility).toBeNull()
  })

  it('counts issues by impact', () => {
    expect(
      countByImpact([issue('critical'), issue('minor'), issue('minor')]),
    ).toEqual({ critical: 1, serious: 0, moderate: 0, minor: 2 })
  })
})

describe('runStartedAt', () => {
  it('reads the UTC start time from a run id', () => {
    expect(runStartedAt('2026-11-27T17-15-00-S5')?.toISOString()).toBe(
      '2026-11-27T17:15:00.000Z',
    )
    expect(runStartedAt('2026-11-27T17-11-28-heal-S2')?.getUTCMinutes()).toBe(
      11,
    )
    expect(runStartedAt('S5')).toBeNull()
  })
})
