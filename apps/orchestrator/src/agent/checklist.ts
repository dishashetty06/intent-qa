export interface AssertRecord {
  text: string
  ok: boolean
}

/**
 * - passed: an assert of this outcome succeeded, in order.
 * - next: the outcome to check now. `failedAttempts` counts asserts of it
 *   that did not succeed yet.
 * - pending: an outcome after the next one.
 */
export type OutcomeState =
  | { text: string; status: 'passed' }
  | { text: string; status: 'next'; failedAttempts: number }
  | { text: string; status: 'pending' }

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

/**
 * Works through the expected outcomes as an ordered checklist. Only an assert
 * of the next outcome counts: asserting a later outcome early proves nothing
 * about the steps before it, so it is ignored.
 */
export function evaluateChecklist(
  expectedOutcomes: readonly string[],
  asserts: readonly AssertRecord[],
): OutcomeState[] {
  let passed = 0
  let failedAttempts = 0

  for (const assert of asserts) {
    const next = expectedOutcomes[passed]
    if (next === undefined || normalize(assert.text) !== normalize(next)) {
      continue
    }
    if (assert.ok) {
      passed += 1
      failedAttempts = 0
    } else {
      failedAttempts += 1
    }
  }

  return expectedOutcomes.map((text, index) => {
    if (index < passed) {
      return { text, status: 'passed' }
    }
    return index === passed
      ? { text, status: 'next', failedAttempts }
      : { text, status: 'pending' }
  })
}
