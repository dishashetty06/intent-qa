import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { secretsFromEnv } from './agent/agent-config.ts'
import { modelFromEnv } from './agent/model-from-env.ts'
import { loadConfig } from './config.ts'
import { RunService } from './runs/run-service.ts'
import { buildServer } from './server.ts'

const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const TARGET_APP = 'http://localhost:5181'
const TODOMVC = 'http://localhost:5193'

const config = loadConfig()
const model = modelFromEnv()
const runs = new RunService({
  runsDir: folder('../runs/'),
  // The target app's tests first, then those for TodoMVC React, served on
  // port 5193 as experiments/README.md shows.
  intentsDirs: [
    { dir: folder('../../../experiments/intents/'), targetUrl: TARGET_APP },
    {
      dir: folder('../../../experiments/intents/todomvc/'),
      targetUrl: TODOMVC,
    },
  ],
  recordingsDirs: [
    { dir: folder('../../baseline-e2e/recorded/'), targetUrl: TARGET_APP },
    {
      dir: folder('../../../experiments/recorded/todomvc/'),
      targetUrl: TODOMVC,
    },
  ],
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
