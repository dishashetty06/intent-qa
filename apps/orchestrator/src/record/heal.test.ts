import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ChatModel } from '../agent/llm.ts'
import {
  assertText,
  click,
  finishPass,
  scriptedModel,
} from '../agent/test-helpers.ts'
import { replayWithHeal, type HealOptions } from './heal.ts'
import type { Recording } from './recording.ts'
import { replayRecording } from './replay.ts'

const SECRET = 'p4ss-secret'

/** The login page, with the sign-in button labelled `button`. */
function appPage(button: string): string {
  return `<!doctype html>
<title>Sign in</title>
<main>
  <label for="email">Email</label><input id="email">
  <label for="password">Password</label><input id="password" type="password">
  <button onclick="document.getElementById('msg').textContent =
    document.getElementById('password').value === '${SECRET}' ? 'Welcome' : 'Invalid password'">${button}</button>
  <p id="msg"></p>
</main>`
}

// Recorded on the original page, where the button says "Sign in".
const RECORDING: Recording = {
  id: 'S9',
  goal: 'Sign in as ana@example.com with password {{password}}.',
  expectedOutcomes: ['Welcome'],
  startPath: '/',
  source: { run: 'run-1', model: 'test-model' },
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
  ],
}

/** A model that fails the test if the replay calls it. */
const NO_MODEL_CALLS: ChatModel = {
  complete: () => Promise.reject(new Error('The model must not be called.')),
}

describe('replay and self-heal', () => {
  let browser: Browser
  let page: Page
  let fixturesDir: string

  beforeAll(async () => {
    browser = await chromium.launch()
    fixturesDir = mkdtempSync(join(tmpdir(), 'heal-fixtures-'))
  }, 30_000)

  afterAll(async () => {
    await browser.close()
    rmSync(fixturesDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    page = await browser.newPage()
  })

  async function serve(button: string): Promise<void> {
    await page.route('http://app.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: appPage(button) }),
    )
  }

  function options(model: ChatModel | null): HealOptions {
    return {
      page,
      recording: RECORDING,
      targetUrl: 'http://app.test/',
      settle: { quietMs: 50, timeoutMs: 1_000, pollMs: 20 },
      executor: {
        fixturesDir,
        secrets: { password: SECRET },
        actionTimeoutMs: 500,
      },
      model,
      run: 'heal-run',
      modelName: 'test-model',
    }
  }

  it('replays a recording without calling the model', async () => {
    await serve('Sign in')

    const report = await replayWithHeal(options(NO_MODEL_CALLS))

    expect(report).toMatchObject({
      verdict: 'PASS',
      mode: 'replay',
      healed: null,
      usage: { totalTokens: 0 },
    })
    expect(report.replay.steps.map((step) => step.description)).toEqual([
      'fill textbox "Email"',
      'fill textbox "Password"',
      'click button "Sign in"',
      'see "Welcome"',
    ])
  })

  it('stops the replay at the first step that fails', async () => {
    await serve('Log in')

    const replay = await replayRecording(options(null))

    expect(replay).toMatchObject({ outcome: 'failed', failedAt: 3 })
    expect(replay.reason).toMatch(/^Step 3 failed: click button "Sign in"\./)
    expect(replay.steps).toHaveLength(3)
  })

  it('calls beforeStep on the page before each step', async () => {
    await serve('Sign in')
    const seen: string[] = []

    await replayRecording({
      ...options(null),
      beforeStep: async (index) => {
        seen.push(`${String(index)}:${await page.inputValue('#email')}`)
      },
    })

    expect(seen).toEqual([
      '1:',
      '2:ana@example.com',
      '3:ana@example.com',
      '4:ana@example.com',
    ])
  })

  it('lets the agent take over from the failed step and heals the recording', async () => {
    await serve('Log in')
    const model = scriptedModel([
      click('button "Log in"'),
      assertText('Welcome'),
      finishPass,
    ])

    const report = await replayWithHeal(options(model))

    expect(report).toMatchObject({ verdict: 'PASS', mode: 'agent' })
    expect(report.usage.totalTokens).toBe(300)
    // The agent sees what the replay did, and starts where it stopped.
    expect(model.prompts[0]).toContain(
      '3. (replayed) click button "Sign in" -> FAILED:',
    )
    // The replay filled the password, but the model never sees it.
    expect(model.prompts.join('\n')).not.toContain(SECRET)

    // The steps that worked stay; the agent's steps replace the rest.
    expect(report.healed).toEqual({
      ...RECORDING,
      source: { run: 'heal-run', model: 'test-model', healedAtStep: 3 },
      steps: [
        ...RECORDING.steps.slice(0, 2),
        { type: 'click', target: { role: 'button', name: 'Log in' } },
        { type: 'assert', text: 'Welcome' },
      ],
    })
  })

  it('calls beforeAgentObserve only once the agent takes over', async () => {
    await serve('Log in')
    let observed = 0
    const model = scriptedModel([click('button "Log in"'), finishPass])

    await replayWithHeal({
      ...options(model),
      beforeAgentObserve: () => {
        observed += 1
        return Promise.resolve()
      },
    })

    expect(observed).toBe(model.prompts.length)
    expect(observed).toBeGreaterThan(0)
  })

  it('blocks a failed replay when no model is set', async () => {
    await serve('Log in')

    const report = await replayWithHeal(options(null))

    expect(report.verdict).toBe('BLOCKED')
    expect(report.reason).toContain('Self-heal needs a model')
  })

  it('heals nothing when the agent cannot pass either', async () => {
    await serve('Log in')
    const model = scriptedModel([
      () => ({ action: 'finish', verdict: 'FAIL', reason: 'No sign-in.' }),
    ])

    const report = await replayWithHeal(options(model))

    expect(report).toMatchObject({ verdict: 'FAIL', healed: null })
  })

  it('blocks when the target cannot be opened', async () => {
    await page.route('http://app.test/**', (route) => route.abort())

    const report = await replayWithHeal(options(NO_MODEL_CALLS))

    expect(report).toMatchObject({ verdict: 'BLOCKED', mode: 'replay' })
    expect(report.reason).toMatch(/^Cannot open http:\/\/app\.test\/: /)
  })
})
