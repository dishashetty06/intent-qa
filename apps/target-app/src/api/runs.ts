import { delay } from '@/lib/delay'

export type RunStatus = 'Succeeded' | 'Succeeded with warnings'

export interface Run {
  id: string
  pipelineId: string
  pipelineName: string
  fileName: string
  status: RunStatus
  rowCount: number
  warningCount: number
}

export type NewRun = Omit<Run, 'id'>

export interface RunsService {
  createRun(run: NewRun): Promise<Run>
  /** Newest first (AC-5.1). */
  listRuns(): Promise<Run[]>
}

/**
 * In-memory stand-in for a runs API. IDs count up from `run-1` and runs carry
 * no timestamps, so the run history is the same on every test run. A page
 * reload starts with no runs.
 */
export function createMockRunsService({
  delayMs,
}: {
  delayMs: number
}): RunsService {
  const runs: Run[] = []

  return {
    async createRun(newRun) {
      await delay(delayMs)
      const run = { ...newRun, id: `run-${String(runs.length + 1)}` }
      runs.push(run)
      return run
    },

    async listRuns() {
      await delay(delayMs)
      return [...runs].reverse()
    },
  }
}
