import { describe, expect, it } from 'vitest'
import {
  recordingSchema,
  recordRun,
  savedReportSchema,
  type SavedReport,
} from './recording.ts'

const LOGIN = [
  '- textbox "Email" [ref=e13]',
  '- textbox "Password" [ref=e16]',
  '- button "Sign in" [ref=e17]',
].join('\n')
const PIPELINES = [
  '- heading "Pipelines" [level=1] [ref=e34]',
  '- link "Upload data" [ref=e61] [cursor=pointer]:',
  '- link "Upload data" [ref=e89] [cursor=pointer]:',
].join('\n')

type Action = SavedReport['steps'][number]['action']

function step(action: Action, snapshot = LOGIN, ok = true) {
  return { snapshot, action, result: { ok } }
}

function report(overrides: Partial<SavedReport> = {}): SavedReport {
  return {
    id: 'S9',
    model: 'openai/gpt-oss-20b',
    verdict: 'PASS',
    targetUrl: 'http://localhost:5181/',
    intent: {
      goal: 'Sign in and open an upload page.',
      expectedOutcomes: ['Welcome'],
    },
    steps: [
      step({ type: 'fill', ref: 'e13', value: 'ana@example.com' }),
      step({ type: 'fill', ref: 'e16', value: '{{password}}' }),
      step({ type: 'click', ref: 'e17' }),
      step({ type: 'assert', text: 'Welcome' }, PIPELINES, false),
      step({ type: 'assert', text: 'Welcome' }, PIPELINES),
      step({ type: 'click', ref: 'e89' }, PIPELINES),
      step({ type: 'finish', verdict: 'PASS', reason: 'Done.' }, PIPELINES),
    ],
    ...overrides,
  }
}

describe('recordRun', () => {
  it('records the steps that succeeded, by role and name', () => {
    expect(recordRun(report(), 'run-1')).toEqual({
      ok: true,
      recording: {
        id: 'S9',
        goal: 'Sign in and open an upload page.',
        expectedOutcomes: ['Welcome'],
        startPath: '/',
        source: { run: 'run-1', model: 'openai/gpt-oss-20b' },
        steps: [
          {
            type: 'fill',
            target: { role: 'textbox', name: 'Email' },
            value: 'ana@example.com',
          },
          {
            type: 'fill',
            target: { role: 'textbox', name: 'Password' },
            value: '{{password}}',
          },
          { type: 'click', target: { role: 'button', name: 'Sign in' } },
          { type: 'assert', text: 'Welcome' },
          {
            type: 'click',
            target: { role: 'link', name: 'Upload data', nth: 1 },
          },
        ],
      },
    })
  })

  it('records a key press by role and name', () => {
    const result = recordRun(
      report({
        steps: [
          step({ type: 'fill', ref: 'e13', value: 'ana@example.com' }),
          step({ type: 'press', ref: 'e13', key: 'Enter' }),
          step({ type: 'assert', text: 'Welcome' }),
          step({ type: 'finish', verdict: 'PASS', reason: 'Done.' }),
        ],
      }),
      'run-1',
    )

    expect(result.ok && result.recording.steps[1]).toEqual({
      type: 'press',
      target: { role: 'textbox', name: 'Email' },
      key: 'Enter',
    })
  })

  it('keeps the placeholder, never a secret value', () => {
    const result = recordRun(report(), 'run-1')
    expect(JSON.stringify(result)).toContain('{{password}}')
  })

  it('refuses a run that did not pass', () => {
    expect(recordRun(report({ verdict: 'FAIL' }), 'run-1')).toEqual({
      ok: false,
      error: 'Only a passed run can be recorded. This run ended with FAIL.',
    })
  })

  it('refuses a run that passed under older rules', () => {
    // The model said PASS but never asserted the expected outcome.
    const result = recordRun(
      report({
        steps: [
          step({ type: 'click', ref: 'e17' }),
          step({ type: 'finish', verdict: 'PASS', reason: 'Done.' }),
        ],
      }),
      'run-1',
    )
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining('current verdict rules') as unknown,
    })
  })

  it('names the step whose element cannot be recorded', () => {
    const result = recordRun(
      report({
        steps: [
          step({ type: 'click', ref: 'e34' }, PIPELINES),
          step({ type: 'assert', text: 'Welcome' }),
          step({ type: 'finish', verdict: 'PASS', reason: 'Done.' }),
        ],
      }),
      'run-1',
    )
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^Step 1: e34 is a heading/) as unknown,
    })
  })

  it('keeps the query of the start URL', () => {
    const result = recordRun(
      report({ targetUrl: 'http://localhost:5181/login?next=%2Fruns' }),
      'run-1',
    )
    expect(result).toMatchObject({
      ok: true,
      recording: { startPath: '/login?next=%2Fruns' },
    })
  })
})

describe('savedReportSchema', () => {
  it('reads a saved report and ignores extra fields', () => {
    const saved = { ...report(), usage: { totalTokens: 10 }, durationMs: 5 }
    expect(savedReportSchema.parse(saved)).toEqual(report())
  })
})

describe('recordingSchema', () => {
  it('reads back a recording written as JSON', () => {
    const result = recordRun(report(), 'run-1')
    if (!result.ok) {
      throw new Error(result.error)
    }
    const json: unknown = JSON.parse(JSON.stringify(result.recording))
    expect(recordingSchema.parse(json)).toEqual(result.recording)
  })

  it('rejects a step with a role that a step cannot act on', () => {
    const result = recordingSchema.safeParse({
      id: 'S9',
      goal: 'Open the page.',
      expectedOutcomes: ['Welcome'],
      startPath: '/',
      source: { run: 'run-1', model: 'm' },
      steps: [{ type: 'click', target: { role: 'heading', name: 'Runs' } }],
    })
    expect(result.success).toBe(false)
  })
})
