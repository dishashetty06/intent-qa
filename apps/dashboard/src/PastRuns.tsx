import { useState } from 'react'
import type { RunSummary } from './api.ts'
import { runStartedAt } from './run-state.ts'

const SHOWN = 8

const TIME = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

function portOf(url: string): string {
  try {
    return new URL(url).port || new URL(url).host
  } catch {
    return ''
  }
}

interface Props {
  runs: RunSummary[]
  shownId: string | null
  onOpen: (id: string) => void
}

/** Finished runs from apps/orchestrator/runs. Opening one costs no tokens. */
export function PastRuns({ runs, shownId, onOpen }: Props) {
  const [all, setAll] = useState(false)
  const visible = all ? runs : runs.slice(0, SHOWN)

  return (
    <section className="panel past">
      <h2>Past runs</h2>
      {runs.length === 0 ? (
        <p className="hint">Finished runs appear here.</p>
      ) : (
        <ul>
          {visible.map((run) => {
            const started = runStartedAt(run.id)
            const port = portOf(run.targetUrl)
            return (
              <li key={run.id}>
                <button
                  type="button"
                  className={`past-run ${run.id === shownId ? 'selected' : ''}`}
                  aria-pressed={run.id === shownId}
                  onClick={() => {
                    onOpen(run.id)
                  }}
                >
                  <span className={`badge ${run.verdict.toLowerCase()}`}>
                    {run.verdict}
                  </span>
                  <span>
                    <strong>{run.scenario}</strong>{' '}
                    {run.kind === 'recording' ? 'replay' : 'agent'}
                    {port && ` · :${port}`}
                    <small>
                      {started ? TIME.format(started) : run.id} ·{' '}
                      {run.tokens.toLocaleString()} tokens ·{' '}
                      {(run.durationMs / 1_000).toFixed(0)} s
                    </small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {runs.length > SHOWN && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setAll(!all)
          }}
        >
          {all ? 'Show fewer' : `Show all ${String(runs.length)}`}
        </button>
      )}
    </section>
  )
}
