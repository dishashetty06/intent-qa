export type Verdict = 'PASS' | 'FAIL' | 'BLOCKED'

export interface VerdictInput {
  /** The model's `finish` action, or null if the run never finished. */
  finish: { verdict: 'PASS' | 'FAIL'; reason: string } | null
  /** Every `assert` the run made, in order. */
  asserts: readonly { text: string; ok: boolean }[]
  /** Why a guardrail stopped the run, or null. */
  blockedReason: string | null
}

export interface RunVerdict {
  verdict: Verdict
  reason: string
}

/**
 * Decides the verdict from what happened, not from the model alone
 * (agent plan §4). A run passes only when the model finished with PASS, made
 * at least one assertion, and every assertion succeeded.
 */
export function decideVerdict({
  finish,
  asserts,
  blockedReason,
}: VerdictInput): RunVerdict {
  if (blockedReason !== null) {
    return { verdict: 'BLOCKED', reason: blockedReason }
  }
  if (finish === null) {
    return { verdict: 'BLOCKED', reason: 'The run ended without a verdict.' }
  }

  const failed = asserts.find((assert) => !assert.ok)
  if (failed) {
    return {
      verdict: 'FAIL',
      reason: `The assertion "${failed.text}" failed.`,
    }
  }
  if (finish.verdict === 'FAIL') {
    return { verdict: 'FAIL', reason: finish.reason }
  }
  if (asserts.length === 0) {
    // Nothing was verified, so the app is not shown to be wrong either.
    return {
      verdict: 'BLOCKED',
      reason: 'The model finished with PASS but made no assertion.',
    }
  }
  return { verdict: 'PASS', reason: finish.reason }
}
