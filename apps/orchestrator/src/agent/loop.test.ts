import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ModelReply } from './actions.ts'
import { InvalidModelReplyError, type ChatModel } from './llm.ts'
import { runIntent, type RunOptions, type RunStep } from './loop.ts'
import type { ChatMessage } from './prompt.ts'
import { refOf } from './test-helpers.ts'

const TARGET_URL = 'http://app.test/'
const SECRET = 'p4ss-secret'

const APP_PAGE = `<!doctype html>
<title>Sign in</title>
<main>
  <h1>Sign in</h1>
  <label for="email">Email</label><input id="email">
  <label for="password">Password</label><input id="password" type="password">
  <button onclick="document.getElementById('msg').textContent =
    document.getElementById('password').value === '${SECRET}' ? 'Welcome' : 'Invalid password'">Sign in</button>
  <p id="msg"></p>
  <a href="http://evil.test/">Leave</a>
</main>`

type Step = (prompt: string) => Partial<ModelReply>

/** A fake model that follows a script and records every prompt it got. */
function scriptedModel(script: Step[]): ChatModel & { prompts: string[] } {
  const prompts: string[] = []
  return {
    prompts,
    complete(messages: readonly ChatMessage[]) {
      const prompt = messages.map((message) => message.content).join('\n')
      prompts.push(prompt)
      const step = script[Math.min(prompts.length - 1, script.length - 1)]
      const reply: ModelReply = {
        thought: 'Next step.',
        action: 'click',
        ref: null,
        value: null,
        file: null,
        text: null,
        verdict: null,
        reason: null,
        ...step?.(prompt),
      }
      return Promise.resolve({
        content: JSON.stringify(reply),
        usage: { promptTokens: 90, completionTokens: 10, totalTokens: 100 },
      })
    },
  }
}

const fill =
  (element: string, value: string): Step =>
  (prompt) => ({
    action: 'fill',
    ref: refOf(prompt, element),
    value,
  })
const click =
  (element: string): Step =>
  (prompt) => ({
    action: 'click',
    ref: refOf(prompt, element),
  })
const assertText =
  (text: string): Step =>
  () => ({ action: 'assert', text })
const finishPass: Step = () => ({
  action: 'finish',
  verdict: 'PASS',
  reason: 'Signed in.',
})

describe('runIntent', () => {
  let browser: Browser
  let page: Page
  let fixturesDir: string

  beforeAll(async () => {
    browser = await chromium.launch()
    fixturesDir = mkdtempSync(join(tmpdir(), 'loop-fixtures-'))
  }, 30_000)

  afterAll(async () => {
    await browser.close()
    rmSync(fixturesDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    page = await browser.newPage()
    await page.route('http://app.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: APP_PAGE }),
    )
    await page.route('http://evil.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<title>Elsewhere</title>',
      }),
    )
  })

  function run(model: ChatModel, extra: Partial<RunOptions> = {}) {
    return runIntent({
      page,
      model,
      intent: {
        goal: 'Sign in as ana@example.com with password {{password}}.',
        expectedOutcomes: ['Welcome'],
      },
      targetUrl: TARGET_URL,
      // The test page has no loading states, so a short quiet time is enough.
      settle: { quietMs: 50, timeoutMs: 1_000, pollMs: 20 },
      executor: {
        fixturesDir,
        secrets: { password: SECRET },
        actionTimeoutMs: 1_000,
      },
      ...extra,
    })
  }

  it('passes a run that asserts the expected outcome', async () => {
    const steps: RunStep[] = []
    const model = scriptedModel([
      fill('textbox "Email"', 'ana@example.com'),
      fill('textbox "Password"', '{{password}}'),
      click('button "Sign in"'),
      assertText('Welcome'),
      finishPass,
    ])

    const report = await run(model, { onStep: (step) => steps.push(step) })

    expect(report.verdict).toBe('PASS')
    expect(report.steps.map((step) => step.action.type)).toEqual([
      'fill',
      'fill',
      'click',
      'assert',
      'finish',
    ])
    expect(report.usage.totalTokens).toBe(500)
    expect(steps).toHaveLength(5)
    // The secret reaches the browser but never a prompt: in later snapshots
    // the filled field shows only the placeholder.
    expect(model.prompts.join('\n')).not.toContain(SECRET)
    expect(model.prompts[2]).toMatch(/textbox "Password".*: \{\{password\}\}/)
  })

  it('fails when an outcome was checked but never seen, even if the model says PASS', async () => {
    const model = scriptedModel([
      fill('textbox "Password"', 'wrong'),
      click('button "Sign in"'),
      assertText('Welcome'),
      finishPass,
    ])

    const report = await run(model)

    expect(report).toMatchObject({
      verdict: 'FAIL',
      reason: 'The outcome "Welcome" was checked but never seen.',
    })
  })

  it('tells the model about an invalid reply and blocks after 3', async () => {
    const model = scriptedModel([() => ({ action: 'click', ref: null })])

    const report = await run(model)

    expect(report.verdict).toBe('BLOCKED')
    expect(report.reason).toBe(
      'The model gave 3 invalid replies. Last: click needs a ref',
    )
    expect(report.invalidReplies).toBe(3)
    expect(model.prompts[1]).toContain(
      'Your last reply was invalid: click needs a ref',
    )
  })

  it('asks again after the model calls a tool instead of replying', async () => {
    const script = scriptedModel([
      fill('textbox "Password"', '{{password}}'),
      click('button "Sign in"'),
      assertText('Welcome'),
      finishPass,
    ])
    let calls = 0
    const flaky: ChatModel = {
      complete: (messages) => {
        calls += 1
        return calls === 1
          ? Promise.reject(new InvalidModelReplyError('You called a tool.'))
          : script.complete(messages)
      },
    }

    const report = await run(flaky)

    expect(report.verdict).toBe('PASS')
    expect(report.invalidReplies).toBe(1)
    expect(script.prompts[0]).toContain(
      'Your last reply was invalid: You called a tool.',
    )
  })

  it('blocks the run when the target cannot be opened', async () => {
    await page.route('http://down.test/**', (route) => route.abort())
    const model = scriptedModel([finishPass])

    const report = await run(model, { targetUrl: 'http://down.test/' })

    expect(report.verdict).toBe('BLOCKED')
    expect(report.reason.startsWith('Cannot open http://down.test/: ')).toBe(
      true,
    )
    expect(model.prompts).toHaveLength(0)
  })

  it('blocks the run when the model API fails', async () => {
    const failing: ChatModel = {
      complete: () => Promise.reject(new Error('Model API returned 401')),
    }

    const report = await run(failing)

    expect(report).toMatchObject({
      verdict: 'BLOCKED',
      reason: 'The model API failed: Model API returned 401',
      steps: [],
    })
  })

  it('blocks the run when the page leaves the target site', async () => {
    const report = await run(scriptedModel([click('link "Leave"'), finishPass]))

    expect(report).toMatchObject({
      verdict: 'BLOCKED',
      reason: 'The page left the target site: http://evil.test/',
    })
  })

  it('blocks a run that repeats the same action', async () => {
    const report = await run(scriptedModel([click('button "Sign in"')]))

    expect(report).toMatchObject({
      verdict: 'BLOCKED',
      reason: 'The same action was repeated 3 times in a row.',
    })
    expect(report.steps).toHaveLength(3)
  })
})
