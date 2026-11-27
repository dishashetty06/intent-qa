import type {
  OutcomeState,
  RunEvent,
  RunInfo,
  StepEvent,
  Verdict,
} from './api.ts'

export interface RunResult {
  verdict: Verdict
  reason: string
  outcomes: OutcomeState[]
  tokens: number
  durationMs: number
  healed: string | null
}

/** Everything the dashboard shows about one run. */
export interface RunState {
  info: RunInfo | null
  steps: StepEvent[]
  result: RunResult | null
  error: string | null
}

export const EMPTY_RUN: RunState = {
  info: null,
  steps: [],
  result: null,
  error: null,
}

export function applyEvent(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case 'started':
      return { ...EMPTY_RUN, info: event.run }
    case 'step':
      return { ...state, steps: [...state.steps, event.step] }
    case 'finished': {
      const { verdict, reason, outcomes, tokens, durationMs, healed } = event
      return {
        ...state,
        result: { verdict, reason, outcomes, tokens, durationMs, healed },
      }
    }
    case 'error':
      return { ...state, error: event.message }
  }
}

export function isRunning(state: RunState): boolean {
  return state.info !== null && state.result === null && state.error === null
}

/** Tokens so far: the final count, or the sum of the agent's steps. */
export function tokensSoFar(state: RunState): number {
  return (
    state.result?.tokens ??
    state.steps.reduce((sum, step) => sum + (step.tokens ?? 0), 0)
  )
}

/** The position of the first agent step after a replayed one, or -1. */
export function takeoverAt(steps: readonly StepEvent[]): number {
  return steps.findIndex(
    (step, position) =>
      step.source === 'agent' && steps[position - 1]?.source === 'replay',
  )
}

/** The outcomes to show: the final ones, or all pending while running. */
export function outcomesOf(state: RunState): OutcomeState[] {
  return (
    state.result?.outcomes ??
    (state.info?.expectedOutcomes ?? []).map((text) => ({
      text,
      status: 'pending' as const,
    }))
  )
}

/**
 * When a run started, from its id: run ids begin with the UTC time, as in
 * 2026-11-27T17-15-00-S5. Returns null for any other id.
 */
export function runStartedAt(id: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})/.exec(id)
  if (match === null) {
    return null
  }
  const [year, month, day, hour, minute, second] = match
    .slice(1)
    .map(Number) as [number, number, number, number, number, number]
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second))
}
