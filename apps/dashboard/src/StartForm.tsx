import { useState, type SyntheticEvent } from 'react'
import type { Choice, RecordingChoice, StartRequest } from './api.ts'

type Mode = 'recording' | 'intent'

interface Props {
  model: string | null
  intents: Choice[]
  recordings: RecordingChoice[]
  busy: boolean
  onStart: (request: StartRequest) => void
}

export function StartForm({
  model,
  intents,
  recordings,
  busy,
  onStart,
}: Props) {
  const [mode, setMode] = useState<Mode>('recording')
  const [targetUrl, setTargetUrl] = useState('http://localhost:5181')
  const [recordingId, setRecordingId] = useState('')
  const [intentId, setIntentId] = useState('')
  const [goal, setGoal] = useState('')
  const [expected, setExpected] = useState('')

  const chosenRecording = recordingId || recordings[0]?.id || ''

  // A test is written for one app, so picking it also picks that app's URL.
  function applyTargetOf(choice: Choice | undefined) {
    if (choice?.targetUrl !== undefined) {
      setTargetUrl(choice.targetUrl)
    }
  }
  const outcomes = expected
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const agentOff = mode === 'intent' && model === null
  const ready =
    !busy &&
    !agentOff &&
    URL.canParse(targetUrl) &&
    (mode === 'recording'
      ? chosenRecording !== ''
      : goal.trim() !== '' && outcomes.length > 0)

  function pickIntent(id: string) {
    setIntentId(id)
    const intent = intents.find((choice) => choice.id === id)
    applyTargetOf(intent)
    if (intent) {
      setGoal(intent.goal)
      setExpected(intent.expectedOutcomes.join('\n'))
    }
  }

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready) return
    onStart(
      mode === 'recording'
        ? { kind: 'recording', targetUrl, recordingId: chosenRecording }
        : {
            kind: 'intent',
            targetUrl,
            goal: goal.trim(),
            expectedOutcomes: outcomes,
            ...(intentId ? { id: intentId } : {}),
          },
    )
  }

  return (
    <form className="panel start" onSubmit={submit}>
      <h2>New run</h2>

      <label className="field">
        <span>App under test</span>
        <input
          type="url"
          value={targetUrl}
          onChange={(event) => {
            setTargetUrl(event.target.value)
          }}
          required
        />
      </label>

      <div className="modes" role="radiogroup" aria-label="What to run">
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'recording'}
          onClick={() => {
            setMode('recording')
            applyTargetOf(
              recordings.find((choice) => choice.id === chosenRecording),
            )
          }}
        >
          <strong>Replay a recorded test</strong>
          <small>
            No model, 0 tokens. Heals with the agent if a step fails.
          </small>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'intent'}
          onClick={() => {
            setMode('intent')
          }}
        >
          <strong>Run the agent</strong>
          <small>Plain-English goal. Uses model tokens.</small>
        </button>
      </div>

      {mode === 'recording' ? (
        <fieldset className="choices">
          <legend>Recorded test</legend>
          {recordings.length === 0 && (
            <p className="hint">
              No recordings yet. Record one with <code>pnpm agent:record</code>.
            </p>
          )}
          {recordings.map((choice) => (
            <label key={choice.id} className="choice">
              <input
                type="radio"
                name="recording"
                value={choice.id}
                checked={chosenRecording === choice.id}
                onChange={() => {
                  setRecordingId(choice.id)
                  applyTargetOf(choice)
                }}
              />
              <span>
                <strong>{choice.id}</strong> · {choice.steps} steps
                <small>{choice.goal}</small>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <>
          {model === null && (
            <p className="hint warn">
              No model is set. Add <code>LLM_API_KEY</code> to <code>.env</code>{' '}
              and restart the orchestrator to run the agent.
            </p>
          )}
          <label className="field">
            <span>Scenario</span>
            <select
              value={intentId}
              onChange={(event) => {
                pickIntent(event.target.value)
              }}
            >
              <option value="">Write my own</option>
              {intents.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.id}: {choice.goal.slice(0, 60)}
                  {choice.goal.length > 60 ? '…' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Goal</span>
            <textarea
              rows={4}
              value={goal}
              placeholder="Sign in as analyst@example.com with the password {{password}}."
              onChange={(event) => {
                setGoal(event.target.value)
                setIntentId('')
              }}
            />
          </label>
          <label className="field">
            <span>Expected outcomes, in order, one per line</span>
            <textarea
              rows={3}
              value={expected}
              placeholder="Choose a pipeline to upload data into."
              onChange={(event) => {
                setExpected(event.target.value)
                setIntentId('')
              }}
            />
          </label>
        </>
      )}

      <button className="primary" type="submit" disabled={!ready}>
        {busy ? 'Running…' : 'Start run'}
      </button>
    </form>
  )
}
