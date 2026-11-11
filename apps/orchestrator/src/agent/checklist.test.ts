import { describe, expect, it } from 'vitest'
import { evaluateChecklist } from './checklist.ts'

const OUTCOMES = ['Choose a pipeline', 'Sign in to Pipeline Console.']

const ok = (text: string) => ({ text, ok: true })
const failed = (text: string) => ({ text, ok: false })

describe('evaluateChecklist', () => {
  it('starts with the first outcome as next', () => {
    expect(evaluateChecklist(OUTCOMES, [])).toEqual([
      { text: 'Choose a pipeline', status: 'next', failedAttempts: 0 },
      { text: 'Sign in to Pipeline Console.', status: 'pending' },
    ])
  })

  it('passes outcomes in order', () => {
    expect(
      evaluateChecklist(OUTCOMES, [
        ok('Choose a pipeline'),
        ok('Sign in to Pipeline Console.'),
      ]).map((outcome) => outcome.status),
    ).toEqual(['passed', 'passed'])
  })

  it('ignores an assert of a later outcome made too early', () => {
    // From a real run: the model checked the login page before signing in.
    expect(
      evaluateChecklist(OUTCOMES, [
        ok('Sign in to Pipeline Console.'),
        ok('Choose a pipeline'),
      ]).map((outcome) => outcome.status),
    ).toEqual(['passed', 'next'])
  })

  it('counts failed attempts of the next outcome until it passes', () => {
    expect(
      evaluateChecklist(OUTCOMES, [
        failed('Choose a pipeline'),
        failed('Choose a pipeline'),
      ])[0],
    ).toEqual({ text: 'Choose a pipeline', status: 'next', failedAttempts: 2 })

    expect(
      evaluateChecklist(OUTCOMES, [
        failed('Choose a pipeline'),
        ok('Choose a pipeline'),
      ])[0],
    ).toEqual({ text: 'Choose a pipeline', status: 'passed' })
  })

  it('ignores asserts of texts that are not outcomes', () => {
    expect(
      evaluateChecklist(OUTCOMES, [failed('Something else'), ok('Other')])[0],
    ).toEqual({ text: 'Choose a pipeline', status: 'next', failedAttempts: 0 })
  })

  it('ignores extra spaces when it compares texts', () => {
    expect(
      evaluateChecklist(OUTCOMES, [ok('  Choose   a pipeline ')])[0]?.status,
    ).toBe('passed')
  })
})
