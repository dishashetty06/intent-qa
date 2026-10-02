import { loadConfig } from './config.ts'
import { buildServer } from './server.ts'

const config = loadConfig()
const server = buildServer(config)

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  server.log.info({ signal }, 'Shutting down')
  await server.close()
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown(signal))
}

try {
  await server.listen({
    host: config.ORCHESTRATOR_HOST,
    port: config.ORCHESTRATOR_PORT,
  })
} catch (error) {
  server.log.error(error, 'Failed to start server')
  process.exit(1)
}
