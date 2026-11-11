import { setTimeout as sleepFor } from 'node:timers/promises'
import { z } from 'zod'
import { modelReplyJsonSchema } from './actions.ts'
import type { ChatMessage } from './prompt.ts'

export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface ModelResponse {
  /** The model's reply text, which must be one JSON action. */
  content: string
  usage: TokenUsage
}

/**
 * The model answered, but not with a usable reply. The agent treats this like
 * an invalid JSON reply: it tells the model and asks again.
 */
export class InvalidModelReplyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidModelReplyError'
  }
}

const failedGenerationSchema = z.object({
  error: z.object({
    code: z.string().optional(),
    failed_generation: z.string(),
  }),
})

/**
 * Groq answers HTTP 400 with a `failed_generation` field when the request was
 * fine but the model's output was not: gpt-oss sometimes calls a tool that was
 * never offered (`tool_use_failed`) or writes text that does not fit the
 * schema (`output_parse_failed`, `json_validate_failed`). Those are bad
 * replies, so the model gets another chance. Returns the message for the
 * model, or null for any other error.
 */
function failedGenerationMessage(status: number, body: string): string | null {
  if (status !== 400) {
    return null
  }
  let parsed
  try {
    parsed = failedGenerationSchema.safeParse(JSON.parse(body))
  } catch {
    return null
  }
  if (!parsed.success) {
    return null
  }
  return parsed.data.error.code === 'tool_use_failed'
    ? 'You called a tool. Reply with the JSON action as text, and do not call tools.'
    : 'Your reply was not JSON that matches the schema. Reply with the JSON action only.'
}

/** Anything that turns messages into one structured reply. */
export interface ChatModel {
  complete(messages: readonly ChatMessage[]): Promise<ModelResponse>
}

export interface OpenAiCompatibleOptions {
  /** For example https://api.groq.com/openai/v1 */
  baseUrl: string
  apiKey: string
  model: string
  /** Sent as `reasoning_effort` when set (low, medium or high). */
  reasoningEffort?: 'low' | 'medium' | 'high'
  /** How often to retry after "429 Too Many Requests". */
  maxRetries?: number
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<unknown>
}

// The subset of the chat completions response that the agent reads.
const completionSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullable() }) }))
    .min(1),
  usage: z.object({
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    total_tokens: z.number(),
  }),
})

/** Longest wait after a 429, so that a wrong header cannot stall a run. */
const MAX_RETRY_DELAY_MS = 60_000

function retryDelayMs(response: Response): number {
  // Groq sends `retry-after` in seconds with every 429.
  const seconds = Number(response.headers.get('retry-after'))
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1_000, MAX_RETRY_DELAY_MS)
    : 1_000
}

/**
 * A client for any OpenAI-compatible chat completions API, such as Groq or
 * Cerebras. It asks for strict structured output, so the reply must match the
 * agent's action schema.
 */
export function createOpenAiCompatibleModel({
  baseUrl,
  apiKey,
  model,
  reasoningEffort,
  maxRetries = 3,
  fetch: fetchFn = fetch,
  sleep = sleepFor,
}: OpenAiCompatibleOptions): ChatModel {
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`

  return {
    async complete(messages) {
      const body = JSON.stringify({
        model,
        messages,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'agent_action',
            strict: true,
            schema: modelReplyJsonSchema(),
          },
        },
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      })

      for (let attempt = 0; ; attempt += 1) {
        const response = await fetchFn(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body,
        })

        if (response.status === 429 && attempt < maxRetries) {
          await sleep(retryDelayMs(response))
          continue
        }
        if (!response.ok) {
          const body = await response.text()
          const badReply = failedGenerationMessage(response.status, body)
          if (badReply !== null) {
            throw new InvalidModelReplyError(badReply)
          }
          throw new Error(
            `Model API returned ${String(response.status)}: ${body.slice(0, 500)}`,
          )
        }

        const parsed = completionSchema.safeParse(await response.json())
        if (!parsed.success) {
          throw new Error(
            `Unexpected model API response:\n${z.prettifyError(parsed.error)}`,
          )
        }
        const { choices, usage } = parsed.data
        return {
          content: choices[0]?.message.content ?? '',
          usage: {
            promptTokens: usage.prompt_tokens,
            completionTokens: usage.completion_tokens,
            totalTokens: usage.total_tokens,
          },
        }
      }
    },
  }
}
