import {
  evaluateChecklist,
  type AssertRecord,
  type OutcomeState,
} from './checklist.ts'

export type Verdict = 'PASS' | 'FAIL' | 'BLOCKED'

export interface VerdictInput {
  /** The model's `finish` action, or null if the run never finished. */
  finish: { verdict: 'PASS' | 'FAIL'; reason: string } | null
  /** The intent's expected outcomes, in the order they must be seen. */
  expectedOutcomes: readonly string[]
  /** Every `assert` the run made, in order. */
  asserts: readonly AssertRecord[]
  /** Why a guardrail stopped the run, or null. */
  blockedReason: string | null
}

export interface RunVerdict {
  verdict: Verdict
  reason: string
  /** The final state of each expected outcome, for the run report. */
  outcomes: OutcomeState[]
}

/**
 * Decides the verdict from what happened, not from the model alone. A run
 * passes only when the model finished with PASS and every expected outcome
 * passed an assert, in order (see checklist.ts).
 */
export function decideVerdict({
  finish,
  expectedOutcomes,
  asserts,
  blockedReason,
}: VerdictInput): RunVerdict {
  const outcomes = evaluateChecklist(expectedOutcomes, asserts)
  const verdict = (v: Verdict, reason: string): RunVerdict => ({
    verdict: v,
    reason,
    outcomes,
  })

  if (blockedReason !== null) {
    return verdict('BLOCKED', blockedReason)
  }
  if (finish === null) {
    return verdict('BLOCKED', 'The run ended without a verdict.')
  }
  if (finish.verdict === 'FAIL') {
    return verdict('FAIL', finish.reason)
  }

  const next = outcomes.find((outcome) => outcome.status === 'next')
  if (next === undefined) {
    return verdict('PASS', finish.reason)
  }
  if (next.failedAttempts > 0) {
    return verdict(
      'FAIL',
      `The outcome "${next.text}" was checked but never seen.`,
    )
  }
  // Nothing was verified for this outcome, so the app is not shown to be
  // wrong either.
  return verdict(
    'BLOCKED',
    `The model finished with PASS before it checked "${next.text}".`,
  )
}
