import { describe, expect, it } from 'vitest'
import { decideVerdict } from './verdict.ts'

const PASS = { verdict: 'PASS' as const, reason: 'All checks passed.' }
const FAIL = { verdict: 'FAIL' as const, reason: 'The modal never opened.' }
const okAssert = { text: 'Run succeeded', ok: true }
const failedAssert = { text: 'Pipeline warnings', ok: false }

describe('decideVerdict', () => {
  it('passes when the model finished with PASS and every assertion held', () => {
    expect(
      decideVerdict({ finish: PASS, asserts: [okAssert], blockedReason: null }),
    ).toEqual({ verdict: 'PASS', reason: 'All checks passed.' })
  })

  it('fails when any assertion failed, even if the model said PASS', () => {
    expect(
      decideVerdict({
        finish: PASS,
        asserts: [okAssert, failedAssert],
        blockedReason: null,
      }),
    ).toEqual({
      verdict: 'FAIL',
      reason: 'The assertion "Pipeline warnings" failed.',
    })
  })

  it('fails when the model finished with FAIL', () => {
    expect(
      decideVerdict({ finish: FAIL, asserts: [okAssert], blockedReason: null }),
    ).toEqual({ verdict: 'FAIL', reason: 'The modal never opened.' })
  })

  it('blocks a PASS that made no assertion', () => {
    expect(
      decideVerdict({ finish: PASS, asserts: [], blockedReason: null }),
    ).toEqual({
      verdict: 'BLOCKED',
      reason: 'The model finished with PASS but made no assertion.',
    })
  })

  it('blocks when a guardrail stopped the run', () => {
    expect(
      decideVerdict({
        finish: null,
        asserts: [okAssert],
        blockedReason: 'The step budget of 20 steps is used up.',
      }),
    ).toEqual({
      verdict: 'BLOCKED',
      reason: 'The step budget of 20 steps is used up.',
    })
  })

  it('blocks when the run ended without a verdict', () => {
    expect(
      decideVerdict({ finish: null, asserts: [], blockedReason: null }),
    ).toEqual({
      verdict: 'BLOCKED',
      reason: 'The run ended without a verdict.',
    })
  })
})
