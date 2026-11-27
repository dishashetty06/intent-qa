import { useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  type Choice,
  type RecordingChoice,
  type RunEvent,
  type RunSummary,
  type StartRequest,
  type Status,
} from './api.ts'
import { applyEvent, EMPTY_RUN, isRunning, type RunState } from './run-state.ts'
import { PastRuns } from './PastRuns.tsx'
import { RunView } from './RunView.tsx'
import { StartForm } from './StartForm.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'

function App() {
  const [status, setStatus] = useState<Status | null>(null)
  const [offline, setOffline] = useState(false)
  const [intents, setIntents] = useState<Choice[]>([])
  const [recordings, setRecordings] = useState<RecordingChoice[]>([])
  const [run, setRun] = useState<RunState>(EMPTY_RUN)
  const [history, setHistory] = useState<RunSummary[]>([])
  const [startError, setStartError] = useState<string | null>(null)
  const source = useRef<EventSource | null>(null)

  const refreshHistory = useCallback(() => {
    api
      .history()
      .then(setHistory)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    Promise.all([api.status(), api.intents(), api.recordings()])
      .then(([nextStatus, nextIntents, nextRecordings]) => {
        setStatus(nextStatus)
        setIntents(nextIntents)
        setRecordings(nextRecordings)
      })
      .catch(() => {
        setOffline(true)
      })
    refreshHistory()
    return () => source.current?.close()
  }, [refreshHistory])

  const follow = useCallback(
    (id: string) => {
      source.current?.close()
      setRun(EMPTY_RUN)
      const events = new EventSource(api.eventsUrl(id))
      source.current = events
      events.onmessage = (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as RunEvent
        setRun((state) => applyEvent(state, event))
        // The server ends the stream after the last event. Close it, or the
        // browser reconnects and replays the run.
        if (event.type === 'finished' || event.type === 'error') {
          events.close()
          refreshHistory()
        }
      }
      events.onerror = () => {
        if (events.readyState === EventSource.CLOSED) {
          setRun((state) =>
            isRunning(state)
              ? { ...state, error: 'Lost the connection to the orchestrator.' }
              : state,
          )
        }
      }
    },
    [refreshHistory],
  )

  function start(request: StartRequest) {
    setStartError(null)
    api
      .start(request)
      .then(({ id }) => {
        follow(id)
      })
      .catch((error: unknown) => {
        setStartError(error instanceof Error ? error.message : String(error))
      })
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>IntentQA</h1>
          <p>Plain-English tests, run live on the accessibility tree.</p>
        </div>
        <div className="top-right">
          <ThemeToggle />
          <span className={`pill ${status?.model ? 'on' : 'off'}`}>
            {offline
              ? 'Orchestrator offline'
              : status === null
                ? 'Connecting…'
                : (status.model ?? 'No model: replay only')}
          </span>
        </div>
      </header>

      {offline && (
        <p className="banner">
          Cannot reach the orchestrator. Start it with{' '}
          <code>pnpm dev:orchestrator</code>, then reload this page.
        </p>
      )}

      <main className="layout">
        <div>
          <StartForm
            model={status?.model ?? null}
            intents={intents}
            recordings={recordings}
            busy={isRunning(run)}
            onStart={start}
          />
          {startError && <p className="banner error">{startError}</p>}
          <PastRuns
            runs={history}
            shownId={run.info?.id ?? null}
            onOpen={(id) => {
              follow(id)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>
        <RunView key={run.info?.id ?? 'none'} state={run} />
      </main>
    </div>
  )
}

export default App
