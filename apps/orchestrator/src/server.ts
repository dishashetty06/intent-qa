import Fastify, { type FastifyInstance } from 'fastify'
import type { Config } from './config.ts'
import { healthRoutes } from './routes/health.ts'
import { runRoutes } from './routes/runs.ts'
import type { RunService } from './runs/run-service.ts'

/**
 * Builds the HTTP server without starting it, so tests can exercise routes
 * through `server.inject()` without opening a port. Without `runs` it serves
 * only the health check.
 */
export function buildServer(
  config: Pick<Config, 'LOG_LEVEL'>,
  runs?: RunService,
): FastifyInstance {
  const server = Fastify({ logger: { level: config.LOG_LEVEL } })

  void server.register(healthRoutes)
  if (runs !== undefined) {
    void server.register(runRoutes, { runs })
  }

  return server
}
