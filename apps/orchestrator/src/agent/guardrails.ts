import type { Action } from './actions.ts'

export interface GuardrailLimits {
  /** Most steps one run may take. */
  maxSteps: number
  /** Most model tokens one run may use. */
  maxTokens: number
  /** The same action this many times in a row counts as a loop. */
  maxRepeats: number
  /** The run must stay on this origin, for example http://localhost:5181. */
  allowedOrigin: string
}

export const DEFAULT_LIMITS: Omit<GuardrailLimits, 'allowedOrigin'> = {
  maxSteps: 20,
  maxTokens: 60_000,
  maxRepeats: 3,
}

export interface RunProgress {
  actions: readonly Action[]
  tokensUsed: number
  currentUrl: string
}

function sameAction(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function isLooping(actions: readonly Action[], maxRepeats: number): boolean {
  const recent = actions.slice(-maxRepeats)
  const [first] = recent
  return (
    recent.length === maxRepeats &&
    first !== undefined &&
    recent.every((action) => sameAction(action, first))
  )
}

/**
 * Checks every limit before the next step. Returns the reason to stop the
 * run, or null when the run may continue.
 */
export function checkGuardrails(
  progress: RunProgress,
  limits: GuardrailLimits,
): string | null {
  if (progress.actions.length >= limits.maxSteps) {
    return `The step budget of ${String(limits.maxSteps)} steps is used up.`
  }
  if (progress.tokensUsed >= limits.maxTokens) {
    return `The token budget of ${String(limits.maxTokens)} tokens is used up.`
  }
  if (new URL(progress.currentUrl).origin !== limits.allowedOrigin) {
    return `The page left the target site: ${progress.currentUrl}`
  }
  if (isLooping(progress.actions, limits.maxRepeats)) {
    return `The same action was repeated ${String(limits.maxRepeats)} times in a row.`
  }
  return null
}
