import type { Browser, Page } from 'playwright'
import type { ExecutorOptions } from '../agent/executor.ts'
import { describeStep, type Recording } from './recording.ts'
import { replayRecording } from './replay.ts'

export interface VisitOptions<State> {
  browser: Browser
  recordings: readonly Recording[]
  /** The app under test, for example http://localhost:5181. */
  targetUrl: string
  executor: ExecutorOptions
  /** Reads the settled page, before each step and after the last one. */
  visit: (page: Page, label: string) => Promise<State>
}

export interface VisitedScenario<State> {
  id: string
  goal: string
  states: State[]
}

export interface VisitResult<State> {
  scenarios: VisitedScenario<State>[]
  /**
   * The recordings that did not replay, with the reason and the states
   * visited before the replay stopped.
   */
  skipped: (VisitedScenario<State> & { reason: string })[]
}

/**
 * Replays each recording with no model calls and visits every page state
 * that the agent saw: before each step and after the last one. A recording
 * that does not replay is skipped, with the states it visited before it
 * stopped.
 */
export async function visitRecordedStates<State>(
  options: VisitOptions<State>,
): Promise<VisitResult<State>> {
  const result: VisitResult<State> = { scenarios: [], skipped: [] }
  for (const recording of options.recordings) {
    // A context, not browser.newPage(), so a visit may open helper pages.
    const context = await options.browser.newContext()
    try {
      const page = await context.newPage()
      const states: State[] = []
      const replay = await replayRecording({
        page,
        recording,
        targetUrl: options.targetUrl,
        executor: options.executor,
        beforeStep: async (index) => {
          const step = recording.steps[index - 1]
          const label = `before step ${String(index)}${step ? `: ${describeStep(step)}` : ''}`
          states.push(await options.visit(page, label))
        },
      })
      if (replay.outcome !== 'passed') {
        result.skipped.push({
          id: recording.id,
          goal: recording.goal,
          states,
          reason: replay.reason,
        })
        continue
      }
      states.push(await options.visit(page, 'after the last step'))
      result.scenarios.push({ id: recording.id, goal: recording.goal, states })
    } finally {
      await context.close()
    }
  }
  return result
}
