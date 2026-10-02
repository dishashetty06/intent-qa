import { afterAll, describe, expect, it } from 'vitest'
import { buildServer } from './server.ts'

describe('GET /health', () => {
  const server = buildServer({ LOG_LEVEL: 'silent' })

  afterAll(async () => {
    await server.close()
  })

  it('reports the service as healthy', async () => {
    const response = await server.inject({ method: 'GET', url: '/health' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'ok' })
  })
})
