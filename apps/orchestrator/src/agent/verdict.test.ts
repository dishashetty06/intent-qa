import { describe, expect, it } from 'vitest'
import { decideVerdict, type VerdictInput } from './verdict.ts'

const PASS = { verdict: 'PASS' as const, reason: 'All checks passed.' }
const FAIL = { verdict: 'FAIL' as const, reason: 'The modal never opened.' }
const OUTCOMES = ['Run succeeded', 'customers-clean.csv']

const ok = (text: string) => ({ text, ok: true })
const failed = (text: string) => ({ text, ok: false })

function decide(input: Partial<VerdictInput>) {
  return decideVerdict({
    finish: PASS,
    expectedOutcomes: OUTCOMES,
    asserts: [],
    blockedReason: null,
    ...input,
  })
}

describe('decideVerdict', () => {
  it('passes when every outcome passed in order and the model said PASS', () => {
    expect(
      decide({ asserts: [ok('Run succeeded'), ok('customers-clean.csv')] }),
    ).toMatchObject({ verdict: 'PASS', reason: 'All checks passed.' })
  })

  it('passes after an early failed assert of an outcome that later passed', () => {
    // From a real run: the model checked once before the page was ready.
    expect(
      decide({
        asserts: [
          failed('Run succeeded'),
          ok('Run succeeded'),
          ok('customers-clean.csv'),
        ],
      }).verdict,
    ).toBe('PASS')
  })

  it('fails when an outcome was checked but never seen', () => {
    expect(decide({ asserts: [failed('Run succeeded')] })).toMatchObject({
      verdict: 'FAIL',
      reason: 'The outcome "Run succeeded" was checked but never seen.',
    })
  })

  it('blocks a PASS that skipped an outcome', () => {
    expect(decide({ asserts: [ok('Run succeeded')] })).toMatchObject({
      verdict: 'BLOCKED',
      reason:
        'The model finished with PASS before it checked "customers-clean.csv".',
    })
  })

  it('does not count outcomes checked out of order', () => {
    expect(
      decide({ asserts: [ok('customers-clean.csv'), ok('Run succeeded')] })
        .verdict,
    ).toBe('BLOCKED')
  })

  it('blocks a PASS that made no assertion', () => {
    expect(decide({}).verdict).toBe('BLOCKED')
  })

  it('fails when the model finished with FAIL', () => {
    expect(decide({ finish: FAIL })).toMatchObject({
      verdict: 'FAIL',
      reason: 'The modal never opened.',
    })
  })

  it('blocks when a guardrail stopped the run', () => {
    expect(
      decide({
        finish: null,
        blockedReason: 'The step budget of 20 steps is used up.',
      }),
    ).toMatchObject({
      verdict: 'BLOCKED',
      reason: 'The step budget of 20 steps is used up.',
    })
  })

  it('blocks when the run ended without a verdict', () => {
    expect(decide({ finish: null })).toMatchObject({
      verdict: 'BLOCKED',
      reason: 'The run ended without a verdict.',
    })
  })

  it('reports the final state of every outcome', () => {
    expect(decide({ asserts: [ok('Run succeeded')] }).outcomes).toEqual([
      { text: 'Run succeeded', status: 'passed' },
      { text: 'customers-clean.csv', status: 'next', failedAttempts: 0 },
    ])
  })
})
