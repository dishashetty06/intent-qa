import type { FastifyPluginCallback } from 'fastify'

export const healthRoutes: FastifyPluginCallback = (server, _options, done) => {
  server.get('/health', () => ({ status: 'ok' }))
  done()
}
