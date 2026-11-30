import { loadAgentConfig } from './agent-config.ts'
import { createOpenAiCompatibleModel, type ChatModel } from './llm.ts'

export interface NamedModel {
  model: ChatModel
  /** For example openai/gpt-oss-20b. */
  name: string
}

/** The model from LLM_* variables, or null when LLM_API_KEY is not set. */
export function modelFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): NamedModel | null {
  let config
  try {
    config = loadAgentConfig(env)
  } catch {
    return null
  }
  return {
    name: config.model,
    model: createOpenAiCompatibleModel({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      ...(config.reasoningEffort
        ? { reasoningEffort: config.reasoningEffort }
        : {}),
    }),
  }
}
