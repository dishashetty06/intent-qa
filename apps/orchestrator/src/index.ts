import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { secretsFromEnv } from './agent/agent-config.ts'
import { modelFromEnv } from './agent/model-from-env.ts'
import { loadConfig } from './config.ts'
import { RunService } from './runs/run-service.ts'
import { buildServer } from './server.ts'

const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const config = loadConfig()
const model = modelFromEnv()
const runs = new RunService({
  runsDir: folder('../runs/'),
  intentsDir: folder('../../../experiments/intents/'),
  recordingsDir: folder('../../baseline-e2e/recorded/'),
  fixturesDir: folder('../../target-app/fixtures/'),
  secrets: secretsFromEnv(process.env),
  model,
  launchBrowser: () => chromium.launch(),
  audit: true,
})
const server = buildServer(config, runs)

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
  server.log.info(
    model === null
      ? 'No model is set (LLM_API_KEY): recorded tests replay, agent runs are off.'
      : `Agent model: ${model.name}`,
  )
} catch (error) {
  server.log.error(error, 'Failed to start server')
  process.exit(1)
}
