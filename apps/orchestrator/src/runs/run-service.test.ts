import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  assertText,
  click,
  fill,
  finishPass,
  scriptedModel,
} from '../agent/test-helpers.ts'
import type { Recording } from '../record/recording.ts'
import {
  RunService,
  type RunEvent,
  type RunServiceOptions,
} from './run-service.ts'

const PAGE = `<!doctype html>
<title>Sign in</title>
<main>
  <label for="email">Email</label><input id="email">
  <button onclick="document.getElementById('msg').textContent = 'Welcome'">Sign in</button>
  <p id="msg"></p>
</main>`

const INTENT = {
  id: 'S9',
  goal: 'Sign in as ana@example.com.',
  expectedOutcomes: ['Welcome'],
}

function recording(button: string): Recording {
  return {
    id: 'S9',
    goal: INTENT.goal,
    expectedOutcomes: ['Welcome'],
    startPath: '/',
    source: { run: 'run-1', model: 'test-model' },
    steps: [
      {
        type: 'fill',
        target: { role: 'textbox', name: 'Email' },
        value: 'ana@example.com',
      },
      { type: 'click', target: { role: 'button', name: button } },
      { type: 'assert', text: 'Welcome' },
    ],
  }
}

describe('RunService', () => {
  let server: Server
  let targetUrl: string
  let root: string
  let options: RunServiceOptions

  beforeAll(async () => {
    server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' })
      response.end(PAGE)
    })
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve)
    })
    targetUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'run-service-'))
    for (const dir of ['runs', 'intents', 'recorded', 'fixtures']) {
      mkdirSync(join(root, dir))
    }
    writeFileSync(join(root, 'intents', 'S9.json'), JSON.stringify(INTENT))
    writeFileSync(
      join(root, 'recorded', 'S9.json'),
      JSON.stringify(recording('Sign in')),
    )
    writeFileSync(
      join(root, 'recorded', 'S10.json'),
      JSON.stringify({ ...recording('Log in'), id: 'S10' }),
    )
    options = {
      runsDir: join(root, 'runs'),
      intentsDirs: [{ dir: join(root, 'intents') }],
      recordingsDirs: [{ dir: join(root, 'recorded') }],
      fixturesDir: join(root, 'fixtures'),
      secrets: {},
      model: null,
      launchBrowser: () => chromium.launch(),
      actionTimeoutMs: 500,
      settle: { quietMs: 50, timeoutMs: 1_000, pollMs: 20 },
      now: () => new Date('2026-11-27T10:00:00Z'),
    }
    return () => {
      rmSync(root, { recursive: true, force: true })
    }
  })

  async function events(service: RunService, id: string) {
    await service.waitFor(id)
    const seen: RunEvent[] = []
    service.subscribe(id, (event) => seen.push(event))
    return seen
  }

  it('lists the intents and recordings it offers', () => {
    const service = new RunService(options)

    expect(service.intents()).toEqual([INTENT])
    expect(service.recordings().map((choice) => choice.id)).toEqual([
      'S10',
      'S9',
    ])
    expect(service.recordings()[1]).toMatchObject({ id: 'S9', steps: 3 })
  })

  it('reads tests from more than one folder, first folder first', async () => {
    const extra = join(root, 'todomvc')
    mkdirSync(extra)
    writeFileSync(
      join(extra, 'T1.json'),
      JSON.stringify({ ...INTENT, id: 'T1' }),
    )
    // The same id in a later folder does not replace the first one.
    writeFileSync(
      join(extra, 'S9.json'),
      JSON.stringify({ ...INTENT, goal: 'Other.' }),
    )
    writeFileSync(
      join(extra, 'T2.json'),
      JSON.stringify({ ...recording('Sign in'), id: 'T2' }),
    )
    const service = new RunService({
      ...options,
      intentsDirs: [{ dir: join(root, 'intents') }, { dir: extra }],
      recordingsDirs: [
        { dir: join(root, 'recorded') },
        { dir: extra, targetUrl: 'http://localhost:5193' },
      ],
    })

    expect(service.intents().map((intent) => [intent.id, intent.goal])).toEqual(
      [
        ['S9', INTENT.goal],
        ['T1', INTENT.goal],
      ],
    )
    expect(service.recordings().map((choice) => choice.id)).toEqual([
      'S10',
      'S9',
      'T2',
    ])
    // Each test carries the app of its folder, when the folder names one.
    expect(service.recordings().map((choice) => choice.targetUrl)).toEqual([
      undefined,
      undefined,
      'http://localhost:5193',
    ])

    const started = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'T2',
    })
    expect(started).toEqual({ ok: true, id: '2026-11-27T10-00-00-heal-T2' })
    if (!started.ok) return
    const seen = await events(service, started.id)
    expect(seen.at(-1)).toMatchObject({
      type: 'finished',
      verdict: 'PASS',
      tokens: 0,
    })
  })

  it('replays a recording with no model and reports every step', async () => {
    const service = new RunService(options)

    const started = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S9',
    })

    expect(started).toEqual({ ok: true, id: '2026-11-27T10-00-00-heal-S9' })
    if (!started.ok) return
    const seen = await events(service, started.id)
    expect(seen.map((event) => event.type)).toEqual([
      'started',
      'step',
      'step',
      'step',
      'finished',
    ])
    expect(seen[1]).toMatchObject({
      type: 'step',
      step: {
        source: 'replay',
        index: 1,
        description: 'fill textbox "Email"',
        ok: true,
        screenshot: 'replay-01.png',
      },
    })
    expect(seen.at(-1)).toMatchObject({
      type: 'finished',
      verdict: 'PASS',
      tokens: 0,
      outcomes: [{ text: 'Welcome', status: 'passed' }],
      healed: null,
    })
    expect(service.activeRun).toBeNull()
  })

  // Three axe-core audits take longer than the default test timeout when
  // every test suite runs at once.
  it('audits each replayed page and saves the issues', async () => {
    const service = new RunService({ ...options, audit: true })

    const started = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S9',
    })
    if (!started.ok) throw new Error(started.error)
    const seen = await events(service, started.id)

    // One audit before each of the three replayed steps.
    const audits = seen.filter((event) => event.type === 'accessibility')
    expect(audits.map((event) => event.states)).toEqual([1, 2, 3])
    // The test page has no lang attribute, which axe-core reports.
    expect(audits.at(-1)?.issues).toContainEqual(
      expect.objectContaining({ source: 'axe', rule: 'html-has-lang' }),
    )
    expect(seen.at(-1)).toMatchObject({ type: 'finished', verdict: 'PASS' })
    expect(
      JSON.parse(
        readFileSync(
          join(root, 'runs', started.id, 'accessibility.json'),
          'utf8',
        ),
      ),
    ).toMatchObject({ issues: audits.at(-1)?.issues })
  }, 30_000)

  it('shows a finished run again after a restart', async () => {
    const first = new RunService(options)
    const started = first.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S9',
    })
    if (!started.ok) throw new Error(started.error)
    await first.waitFor(started.id)

    // A new service, as after restarting the orchestrator.
    const restarted = new RunService(options)
    expect(restarted.history()).toEqual([
      expect.objectContaining({
        id: started.id,
        kind: 'recording',
        verdict: 'PASS',
        targetUrl,
      }),
    ])
    const seen = await events(restarted, started.id)
    expect(seen.map((event) => event.type)).toEqual([
      'started',
      'step',
      'step',
      'step',
      'finished',
    ])
    expect(restarted.info(started.id)).toMatchObject({
      goal: INTENT.goal,
      model: 'none',
    })
    expect(restarted.folder(started.id)).toBe(join(root, 'runs', started.id))
  })

  it('heals a failed replay with the agent and names the healed test', async () => {
    const model = scriptedModel([
      click('button "Sign in"'),
      assertText('Welcome'),
      finishPass,
    ])
    const service = new RunService({
      ...options,
      model: { model, name: 'test-model' },
    })

    const started = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S10',
    })
    if (!started.ok) throw new Error(started.error)
    const seen = await events(service, started.id)

    const steps = seen.flatMap((event) =>
      event.type === 'step' ? [event.step] : [],
    )
    expect(steps.map((step) => `${step.source}:${String(step.ok)}`)).toEqual([
      'replay:true',
      'replay:false',
      'agent:true',
      'agent:true',
      'agent:true',
    ])
    expect(steps[2]?.tokens).toBe(100)
    expect(steps[2]?.thought).toBeTypeOf('string')
    expect(seen.at(-1)).toMatchObject({
      type: 'finished',
      verdict: 'PASS',
      healed: 'S10.spec.ts',
    })
  })

  it('runs an intent with the agent', async () => {
    const model = scriptedModel([
      fill('textbox "Email"', 'ana@example.com'),
      click('button "Sign in"'),
      assertText('Welcome'),
      finishPass,
    ])
    const service = new RunService({
      ...options,
      model: { model, name: 'test-model' },
    })

    const started = service.start({ kind: 'intent', targetUrl, intent: INTENT })
    if (!started.ok) throw new Error(started.error)
    const seen = await events(service, started.id)

    expect(seen[0]).toMatchObject({
      type: 'started',
      run: { kind: 'intent', scenario: 'S9', model: 'test-model' },
    })
    expect(seen.at(-1)).toMatchObject({
      type: 'finished',
      verdict: 'PASS',
      outcomes: [{ text: 'Welcome', status: 'passed' }],
    })
  })

  it('refuses an intent when no model is set', () => {
    const service = new RunService(options)

    expect(
      service.start({ kind: 'intent', targetUrl, intent: INTENT }),
    ).toMatchObject({ ok: false, status: 400 })
  })

  it('refuses a second run while one is going', async () => {
    const service = new RunService(options)
    const first = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S9',
    })

    expect(
      service.start({ kind: 'recording', targetUrl, recordingId: 'S9' }),
    ).toMatchObject({ ok: false, status: 409 })
    if (first.ok) await service.waitFor(first.id)
  })

  it('refuses unknown recordings and bad input', () => {
    const service = new RunService(options)

    expect(
      service.start({ kind: 'recording', targetUrl, recordingId: 'S404' }),
    ).toMatchObject({ ok: false, status: 404 })
    expect(
      service.start({ kind: 'recording', targetUrl, recordingId: '../x' }),
    ).toMatchObject({ ok: false, status: 400 })
    expect(
      service.start({
        kind: 'recording',
        targetUrl: 'not a url',
        recordingId: 'S9',
      }),
    ).toMatchObject({ ok: false, status: 400 })
  })

  it('reports an error when the browser cannot start', async () => {
    const service = new RunService({
      ...options,
      launchBrowser: () => Promise.reject(new Error('no browser')),
    })

    const started = service.start({
      kind: 'recording',
      targetUrl,
      recordingId: 'S9',
    })
    if (!started.ok) throw new Error(started.error)

    expect(await service.waitFor(started.id)).toEqual({
      type: 'error',
      message: 'no browser',
    })
    expect(service.activeRun).toBeNull()
  })
})
