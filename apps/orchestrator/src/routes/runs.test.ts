import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Recording } from '../record/recording.ts'
import { RunService, type RunEvent } from '../runs/run-service.ts'
import { buildServer } from '../server.ts'

const RECORDING: Recording = {
  id: 'S9',
  goal: 'Open the page.',
  expectedOutcomes: ['Hello'],
  startPath: '/',
  source: { run: 'run-1', model: 'test-model' },
  steps: [{ type: 'assert', text: 'Hello' }],
}

function address(server: Server): string {
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
}

describe('run routes', () => {
  let target: Server
  let root: string
  let runs: RunService
  const api = () => buildServer({ LOG_LEVEL: 'silent' }, runs)

  beforeAll(async () => {
    target = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' })
      response.end('<main><p>Hello</p></main>')
    })
    await new Promise<void>((resolve) => {
      target.listen(0, '127.0.0.1', resolve)
    })
    root = mkdtempSync(join(tmpdir(), 'run-routes-'))
    for (const dir of ['runs', 'intents', 'recorded']) {
      mkdirSync(join(root, dir))
    }
    writeFileSync(join(root, 'recorded', 'S9.json'), JSON.stringify(RECORDING))
    runs = new RunService({
      runsDir: join(root, 'runs'),
      intentsDirs: [{ dir: join(root, 'intents') }],
      recordingsDirs: [{ dir: join(root, 'recorded') }],
      fixturesDir: root,
      secrets: {},
      model: null,
      launchBrowser: () => chromium.launch(),
      settle: { quietMs: 50, timeoutMs: 1_000, pollMs: 20 },
    })
  })

  afterAll(async () => {
    await new Promise((resolve) => target.close(resolve))
    rmSync(root, { recursive: true, force: true })
  })

  it('reports the model and the recordings', async () => {
    const server = api()

    const status = await server.inject({ method: 'GET', url: '/api/status' })
    const recordings = await server.inject({
      method: 'GET',
      url: '/api/recordings',
    })

    expect(status.json()).toEqual({ model: null, activeRun: null })
    expect(recordings.json()).toEqual([
      {
        id: 'S9',
        goal: 'Open the page.',
        expectedOutcomes: ['Hello'],
        steps: 1,
      },
    ])
    await server.close()
  })

  it('rejects a bad request and an agent run without a model', async () => {
    const server = api()

    const bad = await server.inject({
      method: 'POST',
      url: '/api/runs',
      payload: { kind: 'intent', targetUrl: 'nope', goal: '' },
    })
    const noModel = await server.inject({
      method: 'POST',
      url: '/api/runs',
      payload: {
        kind: 'intent',
        targetUrl: address(target),
        goal: 'Open the page.',
        expectedOutcomes: ['Hello'],
      },
    })

    expect(bad.statusCode).toBe(400)
    expect(noModel.statusCode).toBe(400)
    expect(noModel.json<{ error: string }>().error).toMatch(/LLM_API_KEY/)
    await server.close()
  })

  it('streams a run as server-sent events and serves its screenshots', async () => {
    const server = api()
    await server.listen({ port: 0, host: '127.0.0.1' })

    const started = await fetch(`${address(server.server)}/api/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: 'recording',
        targetUrl: address(target),
        recordingId: 'S9',
      }),
    })
    expect(started.status).toBe(202)
    const { id } = (await started.json()) as { id: string }

    // The stream ends after the last event, so the whole body can be read.
    const stream = await fetch(
      `${address(server.server)}/api/runs/${id}/events`,
    )
    expect(stream.headers.get('content-type')).toBe('text/event-stream')
    const events = (await stream.text())
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)) as RunEvent)
    expect(events.map((event) => event.type)).toEqual([
      'started',
      'step',
      'finished',
    ])
    expect(events[2]).toMatchObject({ verdict: 'PASS' })

    const image = await fetch(
      `${address(server.server)}/api/runs/${id}/files/replay-01.png`,
    )
    expect(image.headers.get('content-type')).toBe('image/png')
    const missing = await fetch(
      `${address(server.server)}/api/runs/${id}/files/report.json`,
    )
    expect(missing.status).toBe(404)
    const unknown = await fetch(`${address(server.server)}/api/runs/x/events`)
    expect(unknown.status).toBe(404)
    await server.close()
  })
})
