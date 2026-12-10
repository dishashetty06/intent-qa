import { Fragment, useEffect, useRef, useState } from 'react'
import { AccessibilityPanel } from './AccessibilityPanel.tsx'
import { api, type OutcomeState, type StepEvent } from './api.ts'
import {
  isRunning,
  outcomesOf,
  takeoverAt,
  tokensSoFar,
  type RunState,
} from './run-state.ts'

function seconds(ms: number): string {
  return `${(ms / 1_000).toFixed(1)} s`
}

const OUTCOME_MARK: Record<OutcomeState['status'], string> = {
  passed: '✓',
  next: '…',
  pending: '·',
}

function StatusBadge({ state }: { state: RunState }) {
  if (state.error !== null) {
    return <span className="badge error">Error</span>
  }
  if (state.result !== null) {
    const verdict = state.result.verdict
    return <span className={`badge ${verdict.toLowerCase()}`}>{verdict}</span>
  }
  return <span className="badge running">Running</span>
}

function StepItem({
  step,
  selected,
  onSelect,
}: {
  step: StepEvent
  selected: boolean
  onSelect: () => void
}) {
  return (
    <li>
      <button
        type="button"
        className={`step ${step.ok ? 'ok' : 'failed'} ${selected ? 'selected' : ''}`}
        onClick={onSelect}
        aria-pressed={selected}
      >
        <span className={`source ${step.source}`}>
          {step.source === 'replay' ? 'Replay' : 'Agent'} {step.index}
        </span>
        <code className="action">{step.description}</code>
        <span className="result">
          {step.ok ? '✓' : '✗'} {step.message}
        </span>
        {step.thought && <span className="thought">“{step.thought}”</span>}
        <span className="meta">
          {step.tokens === undefined
            ? '0 tokens'
            : `${String(step.tokens)} tokens`}{' '}
          · {seconds(step.durationMs)}
        </span>
      </button>
    </li>
  )
}

export function RunView({ state }: { state: RunState }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const listEnd = useRef<HTMLLIElement>(null)
  const running = isRunning(state)
  const { info, steps } = state

  // While the run goes on, follow the newest step.
  const shown = chosen ?? steps.length - 1
  const shownStep = steps[shown]

  useEffect(() => {
    if (running) {
      listEnd.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [steps.length, running])

  if (info === null) {
    return (
      <section className="panel empty">
        <h2>Live run</h2>
        <p>
          Start a run to watch each step here as it happens: what the replay or
          the agent did, why, and what the page looked like.
        </p>
      </section>
    )
  }

  const takeover = takeoverAt(steps)

  return (
    <section className="panel run" aria-live="polite">
      <header className="run-head">
        <div>
          <p className="eyebrow">
            {info.kind === 'recording' ? 'Recorded test' : 'Agent run'} ·{' '}
            {info.scenario}
          </p>
          <h2>{info.goal}</h2>
        </div>
        <StatusBadge state={state} />
      </header>

      <dl className="stats">
        <div>
          <dt>Steps</dt>
          <dd>{steps.length}</dd>
        </div>
        <div>
          <dt>Tokens</dt>
          <dd>{tokensSoFar(state).toLocaleString()}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{state.result ? seconds(state.result.durationMs) : '…'}</dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>{info.model}</dd>
        </div>
      </dl>

      {(state.result ?? state.error) && (
        <p className={`reason ${state.error ? 'error' : ''}`}>
          {state.error ?? state.result?.reason}
          {state.result?.healed && (
            <>
              {' '}
              Healed test saved as <code>{state.result.healed}</code> in the run
              folder.
            </>
          )}
        </p>
      )}

      <div className="run-body">
        <div>
          <h3>Expected outcomes</h3>
          <ol className="outcomes">
            {outcomesOf(state).map((outcome) => (
              <li key={outcome.text} className={outcome.status}>
                <span aria-hidden="true">{OUTCOME_MARK[outcome.status]}</span>{' '}
                {outcome.text}
              </li>
            ))}
          </ol>

          <h3>Steps</h3>
          <ol className="steps">
            {steps.map((step, position) => (
              <Fragment key={`${step.source}-${String(step.index)}`}>
                {position === takeover && (
                  <li className="takeover">
                    The replay failed here. The agent takes over.
                  </li>
                )}
                <StepItem
                  step={step}
                  selected={position === shown}
                  onSelect={() => {
                    setChosen(position)
                  }}
                />
              </Fragment>
            ))}
            {running && (
              <li className="waiting" ref={listEnd}>
                {steps.length === 0 ? 'Opening the app…' : 'Next step…'}
              </li>
            )}
          </ol>
        </div>

        <figure className="shot">
          {shownStep?.screenshot ? (
            <a
              href={api.fileUrl(info.id, shownStep.screenshot)}
              target="_blank"
              rel="noreferrer"
              title="Open full size"
            >
              <img
                src={api.fileUrl(info.id, shownStep.screenshot)}
                alt={`The page after ${shownStep.description}`}
              />
            </a>
          ) : (
            <div className="shot-empty">No screenshot yet</div>
          )}
          <figcaption>
            {shownStep
              ? `After ${shownStep.source} step ${String(shownStep.index)}: ${shownStep.description}`
              : info.targetUrl}
          </figcaption>
        </figure>
      </div>

      {state.accessibility && (
        <AccessibilityPanel audit={state.accessibility} running={running} />
      )}
    </section>
  )
}
