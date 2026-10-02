import Fastify, { type FastifyInstance } from 'fastify'
import type { Config } from './config.ts'
import { healthRoutes } from './routes/health.ts'

/**
 * Builds the HTTP server without starting it, so tests can exercise routes
 * through `server.inject()` without opening a port.
 */
export function buildServer(
  config: Pick<Config, 'LOG_LEVEL'>,
): FastifyInstance {
  const server = Fastify({ logger: { level: config.LOG_LEVEL } })

  void server.register(healthRoutes)

  return server
}
