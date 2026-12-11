import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FastifyPluginCallback } from 'fastify'
import { z } from 'zod'
import type { RunEvent, RunRequest, RunService } from '../runs/run-service.ts'

const startSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('intent'),
    targetUrl: z.url(),
    id: z
      .string()
      .regex(/^[\w-]{1,40}$/)
      .default('query'),
    goal: z.string().trim().min(1).max(2_000),
    expectedOutcomes: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  }),
  z.strictObject({
    kind: z.literal('recording'),
    targetUrl: z.url(),
    recordingId: z.string().min(1),
  }),
])

/** Screenshot files that a run saves, such as step-01.png or replay-03.png. */
const SCREENSHOT = /^(step|replay)-\d{2,3}\.png$/

interface RunParams {
  id: string
}

function isEnd(event: RunEvent): boolean {
  return event.type === 'finished' || event.type === 'error'
}

/** The dashboard's API: start runs and follow them live. */
export const runRoutes: FastifyPluginCallback<{ runs: RunService }> = (
  server,
  { runs },
  done,
) => {
  server.get('/api/status', () => ({
    model: runs.modelName,
    activeRun: runs.activeRun,
  }))

  server.get('/api/intents', () => runs.intents())

  server.get('/api/recordings', () => runs.recordings())

  server.get('/api/runs', () => runs.history())

  server.post('/api/runs', (request, reply) => {
    const parsed = startSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: z.prettifyError(parsed.error) })
    }
    const body = parsed.data
    const runRequest: RunRequest =
      body.kind === 'intent'
        ? {
            kind: 'intent',
            targetUrl: body.targetUrl,
            intent: {
              id: body.id,
              goal: body.goal,
              expectedOutcomes: body.expectedOutcomes,
            },
          }
        : body
    const result = runs.start(runRequest)
    return result.ok
      ? reply.code(202).send({ id: result.id })
      : reply.code(result.status).send({ error: result.error })
  })

  server.get<{ Params: RunParams }>('/api/runs/:id', (request, reply) => {
    const info = runs.info(request.params.id)
    return info === null
      ? reply.code(404).send({ error: 'No such run.' })
      : info
  })

  // Server-sent events: every event so far, then each new one as it happens.
  server.get<{ Params: RunParams }>(
    '/api/runs/:id/events',
    (request, reply) => {
      const { id } = request.params
      if (runs.info(id) === null) {
        return reply.code(404).send({ error: 'No such run.' })
      }
      reply.hijack()
      const stream = reply.raw
      stream.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      })
      const unsubscribe = runs.subscribe(id, (event) => {
        stream.write(`data: ${JSON.stringify(event)}\n\n`)
        if (isEnd(event)) {
          stream.end()
        }
      })
      request.raw.on('close', () => unsubscribe?.())
      return reply
    },
  )

  server.get<{ Params: RunParams & { name: string } }>(
    '/api/runs/:id/files/:name',
    async (request, reply) => {
      const folder = runs.folder(request.params.id)
      if (folder === null || !SCREENSHOT.test(request.params.name)) {
        return reply.code(404).send({ error: 'No such file.' })
      }
      try {
        const image = await readFile(join(folder, request.params.name))
        return await reply.type('image/png').send(image)
      } catch {
        return reply.code(404).send({ error: 'No such file.' })
      }
    },
  )

  done()
}
