import { z } from 'zod'
import type { Secrets } from './secrets.ts'

const agentEnvSchema = z.object({
  LLM_BASE_URL: z.url().default('https://api.groq.com/openai/v1'),
  LLM_API_KEY: z
    .string()
    .min(1, 'Set LLM_API_KEY in .env. A free Groq key works.'),
  LLM_MODEL: z.string().min(1).default('openai/gpt-oss-20b'),
  LLM_REASONING_EFFORT: z.enum(['low', 'medium', 'high']).optional(),
})

export interface AgentConfig {
  baseUrl: string
  apiKey: string
  model: string
  reasoningEffort?: 'low' | 'medium' | 'high'
  /** From `SECRET_*` variables: SECRET_PASSWORD fills {{password}}. */
  secrets: Secrets
}

const SECRET_PREFIX = 'SECRET_'

/** Secrets from `SECRET_*` variables: SECRET_PASSWORD fills {{password}}. */
export function secretsFromEnv(env: NodeJS.ProcessEnv): Secrets {
  return Object.fromEntries(
    Object.entries(env)
      .filter(
        (entry): entry is [string, string] =>
          entry[0].startsWith(SECRET_PREFIX) && Boolean(entry[1]),
      )
      .map(([key, value]) => [
        key.slice(SECRET_PREFIX.length).toLowerCase(),
        value,
      ]),
  )
}

export function loadAgentConfig(
  env: NodeJS.ProcessEnv = process.env,
): AgentConfig {
  const result = agentEnvSchema.safeParse(env)
  if (!result.success) {
    throw new Error(
      `Invalid agent configuration:\n${z.prettifyError(result.error)}`,
    )
  }
  const { LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, LLM_REASONING_EFFORT } =
    result.data
  return {
    baseUrl: LLM_BASE_URL,
    apiKey: LLM_API_KEY,
    model: LLM_MODEL,
    ...(LLM_REASONING_EFFORT ? { reasoningEffort: LLM_REASONING_EFFORT } : {}),
    secrets: secretsFromEnv(env),
  }
}
