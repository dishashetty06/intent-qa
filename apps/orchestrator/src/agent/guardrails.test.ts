import { describe, expect, it } from 'vitest'
import type { Action } from './actions.ts'
import { checkGuardrails, type GuardrailLimits } from './guardrails.ts'

const LIMITS: GuardrailLimits = {
  maxSteps: 5,
  maxTokens: 1_000,
  maxRepeats: 3,
  allowedOrigin: 'http://localhost:5181',
}

const click = (ref: string): Action => ({ type: 'click', ref })

function progress(actions: Action[], overrides = {}) {
  return {
    actions,
    tokensUsed: 0,
    currentUrl: 'http://localhost:5181/pipelines',
    ...overrides,
  }
}

describe('checkGuardrails', () => {
  it('lets a normal run continue', () => {
    expect(
      checkGuardrails(progress([click('e1'), click('e2')]), LIMITS),
    ).toBeNull()
  })

  it('stops when the step budget is used up', () => {
    const actions = ['e1', 'e2', 'e3', 'e4', 'e5'].map(click)

    expect(checkGuardrails(progress(actions), LIMITS)).toBe(
      'The step budget of 5 steps is used up.',
    )
  })

  it('stops when the token budget is used up', () => {
    expect(checkGuardrails(progress([], { tokensUsed: 1_000 }), LIMITS)).toBe(
      'The token budget of 1000 tokens is used up.',
    )
  })

  it('stops when the page leaves the target site', () => {
    expect(
      checkGuardrails(
        progress([], { currentUrl: 'https://example.com/login' }),
        LIMITS,
      ),
    ).toBe('The page left the target site: https://example.com/login')
  })

  it('stops when the same action repeats 3 times in a row', () => {
    expect(
      checkGuardrails(
        progress([click('e1'), click('e2'), click('e2'), click('e2')]),
        LIMITS,
      ),
    ).toBe('The same action was repeated 3 times in a row.')
  })

  it('does not count the same action with a different value as a loop', () => {
    const fills: Action[] = ['a', 'b', 'c'].map((value) => ({
      type: 'fill',
      ref: 'e3',
      value,
    }))

    expect(checkGuardrails(progress(fills), LIMITS)).toBeNull()
  })
})
