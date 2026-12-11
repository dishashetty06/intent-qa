import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isRunId, listSavedRuns, loadSavedRun } from './saved-run.ts'

const SNAPSHOT =
  '- textbox "Email address" [ref=e13]\n- button "Log in" [ref=e17]'

function agentStep(index: number, action: object, tokens = 100) {
  return {
    index,
    url: 'http://app.test/',
    snapshot: SNAPSHOT,
    thought: `thought ${String(index)}`,
    action,
    result: { ok: true, message: 'Done.' },
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: tokens },
    durationMs: 10,
    screenshot: `C:/runs/x/step-${String(index).padStart(2, '0')}.png`,
  }
}

const AGENT_REPORT = {
  id: 'S5',
  model: 'openai/gpt-oss-20b',
  verdict: 'PASS',
  reason: 'All expected outcomes passed',
  intent: { goal: 'Sign in.', expectedOutcomes: ['Welcome'] },
  targetUrl: 'http://app.test/',
  steps: [
    agentStep(1, { type: 'click', ref: 'e17' }),
    agentStep(2, { type: 'assert', text: 'Welcome' }),
  ],
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 200 },
  invalidReplies: 0,
  durationMs: 2000,
}

// An older replay-only report: no goal, URL or model saved.
const REPLAY_REPORT = {
  id: 'S2',
  verdict: 'BLOCKED',
  reason: 'Step 1 failed.',
  mode: 'replay',
  replay: {
    outcome: 'failed',
    reason: 'Step 1 failed.',
    steps: [
      {
        index: 1,
        description: 'fill textbox "Email"',
        result: { ok: false, message: 'Timeout.' },
        durationMs: 5000,
        screenshot: 'C:/runs/y/replay-01.png',
      },
    ],
    failedAt: 1,
    asserts: [],
    durationMs: 5000,
  },
  agent: null,
  healed: null,
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  durationMs: 5100,
}

describe('saved runs', () => {
  let runsDir: string
  const goalOf = (scenario: string) => ({
    goal: `Goal of ${scenario}`,
    expectedOutcomes: ['Invalid email or password'],
  })

  function save(id: string, report: object) {
    mkdirSync(join(runsDir, id))
    writeFileSync(join(runsDir, id, 'report.json'), JSON.stringify(report))
  }

  beforeEach(() => {
    runsDir = mkdtempSync(join(tmpdir(), 'saved-runs-'))
  })

  afterEach(() => {
    rmSync(runsDir, { recursive: true, force: true })
  })

  it('reads an agent run back as events', () => {
    save('2026-11-27T17-15-00-S5', AGENT_REPORT)

    const run = loadSavedRun(runsDir, '2026-11-27T17-15-00-S5', goalOf)

    expect(run?.info).toMatchObject({
      kind: 'intent',
      scenario: 'S5',
      goal: 'Sign in.',
      model: 'openai/gpt-oss-20b',
    })
    expect(run?.events.map((event) => event.type)).toEqual([
      'started',
      'step',
      'step',
      'finished',
    ])
    expect(run?.events[1]).toMatchObject({
      step: {
        source: 'agent',
        description: 'click button "Log in"',
        thought: 'thought 1',
        tokens: 100,
        screenshot: 'step-01.png',
      },
    })
    expect(run?.events.at(-1)).toMatchObject({
      verdict: 'PASS',
      tokens: 200,
      outcomes: [{ text: 'Welcome', status: 'passed' }],
    })
  })

  it('adds the saved accessibility issues before the end of the run', () => {
    const id = '2026-11-27T17-15-00-S5'
    save(id, AGENT_REPORT)
    const issue = {
      source: 'tree',
      rule: 'ambiguous-name',
      impact: 'moderate',
      help: 'Controls with the same role should have different names',
      element: 'link "Upload data" (2 on the page)',
      pages: ['/pipelines'],
    }
    writeFileSync(
      join(runsDir, id, 'accessibility.json'),
      JSON.stringify({ issues: [issue], states: [{}, {}] }),
    )

    const run = loadSavedRun(runsDir, id, goalOf)

    expect(run?.events.map((event) => event.type)).toEqual([
      'started',
      'step',
      'step',
      'accessibility',
      'finished',
    ])
    expect(run?.events[3]).toEqual({
      type: 'accessibility',
      issues: [issue],
      states: 2,
    })
  })

  it('reads an old replay report and finds its goal', () => {
    save('2026-11-27T15-56-45-heal-S2', REPLAY_REPORT)

    const run = loadSavedRun(runsDir, '2026-11-27T15-56-45-heal-S2', goalOf)

    expect(run?.info).toMatchObject({
      kind: 'recording',
      scenario: 'S2',
      goal: 'Goal of S2',
      model: 'none',
    })
    expect(run?.events[1]).toMatchObject({
      step: { source: 'replay', ok: false, screenshot: 'replay-01.png' },
    })
    expect(run?.events.at(-1)).toMatchObject({
      verdict: 'BLOCKED',
      outcomes: [{ text: 'Invalid email or password', status: 'next' }],
    })
  })

  it('lists finished runs newest first and skips the rest', () => {
    save('2026-11-27T15-56-45-heal-S2', REPLAY_REPORT)
    save('2026-11-27T17-15-00-S5', AGENT_REPORT)
    mkdirSync(join(runsDir, '2026-11-27T18-00-00-S1')) // still running
    save('2026-11-27T19-00-00-S3', { broken: true })

    expect(listSavedRuns(runsDir, goalOf)).toEqual([
      {
        id: '2026-11-27T17-15-00-S5',
        kind: 'intent',
        scenario: 'S5',
        verdict: 'PASS',
        tokens: 200,
        durationMs: 2000,
        targetUrl: 'http://app.test/',
      },
      expect.objectContaining({ id: '2026-11-27T15-56-45-heal-S2' }),
    ])
  })

  it('accepts only run folder names', () => {
    expect(isRunId('2026-11-27T17-15-00-S5')).toBe(true)
    expect(isRunId('2026-11-27T17-15-00-heal-S2')).toBe(true)
    expect(isRunId('../secrets')).toBe(false)
    expect(isRunId('M1-rename-ids')).toBe(false)
    expect(loadSavedRun(runsDir, '../x', goalOf)).toBeNull()
  })
})
