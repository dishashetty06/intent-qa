// The orchestrator's API. Vite forwards /api to the orchestrator on port 3100.
// These types mirror apps/orchestrator/src/runs/run-service.ts.

export type Verdict = 'PASS' | 'FAIL' | 'BLOCKED'

export interface RunInfo {
  id: string
  kind: 'intent' | 'recording'
  scenario: string
  goal: string
  expectedOutcomes: string[]
  targetUrl: string
  model: string
}

export interface StepEvent {
  source: 'replay' | 'agent'
  index: number
  description: string
  ok: boolean
  message: string
  thought?: string
  tokens?: number
  durationMs: number
  screenshot?: string
}

export type OutcomeState =
  | { text: string; status: 'passed' }
  | { text: string; status: 'next'; failedAttempts: number }
  | { text: string; status: 'pending' }

export type Impact = 'critical' | 'serious' | 'moderate' | 'minor'

/** An accessibility problem, from axe-core or from the tree the agent reads. */
export interface Issue {
  source: 'axe' | 'tree'
  rule: string
  impact: Impact
  help: string
  element: string
  /** The URL paths where it was seen. */
  pages: string[]
}

export type RunEvent =
  | { type: 'started'; run: RunInfo }
  | { type: 'step'; step: StepEvent }
  | { type: 'accessibility'; issues: Issue[]; states: number }
  | {
      type: 'finished'
      verdict: Verdict
      reason: string
      outcomes: OutcomeState[]
      tokens: number
      durationMs: number
      healed: string | null
    }
  | { type: 'error'; message: string }

export interface Status {
  /** The agent's model, or null when no API key is set. */
  model: string | null
  activeRun: string | null
}

export interface Choice {
  id: string
  goal: string
  expectedOutcomes: string[]
  /** The app that the test is written for, if known. */
  targetUrl?: string
}

export interface RecordingChoice extends Choice {
  steps: number
}

/** A finished run saved in apps/orchestrator/runs. */
export interface RunSummary {
  id: string
  kind: RunInfo['kind']
  scenario: string
  verdict: Verdict
  tokens: number
  durationMs: number
  targetUrl: string
}

export type StartRequest =
  | {
      kind: 'intent'
      targetUrl: string
      id?: string
      goal: string
      expectedOutcomes: string[]
    }
  | { kind: 'recording'; targetUrl: string; recordingId: string }

async function json<T>(response: Response): Promise<T> {
  const body = (await response.json()) as T | { error: string }
  if (!response.ok) {
    const error =
      typeof body === 'object' && body !== null && 'error' in body
        ? body.error
        : response.statusText
    throw new Error(error)
  }
  return body as T
}

export const api = {
  status: () => fetch('/api/status').then((r) => json<Status>(r)),
  intents: () => fetch('/api/intents').then((r) => json<Choice[]>(r)),
  recordings: () =>
    fetch('/api/recordings').then((r) => json<RecordingChoice[]>(r)),
  history: () => fetch('/api/runs').then((r) => json<RunSummary[]>(r)),
  start: (request: StartRequest) =>
    fetch('/api/runs', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    }).then((r) => json<{ id: string }>(r)),
  eventsUrl: (id: string) => `/api/runs/${encodeURIComponent(id)}/events`,
  fileUrl: (id: string, name: string) =>
    `/api/runs/${encodeURIComponent(id)}/files/${encodeURIComponent(name)}`,
}
