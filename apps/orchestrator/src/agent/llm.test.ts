import { describe, expect, it, vi } from 'vitest'
import { createOpenAiCompatibleModel, InvalidModelReplyError } from './llm.ts'
import type { ChatMessage } from './prompt.ts'

const MESSAGES: ChatMessage[] = [
  { role: 'system', content: 'Rules.' },
  { role: 'user', content: 'Intent.' },
]

function completion(content: string) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content, reasoning: 'hidden' } }],
      usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

function setup(responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>()
  for (const response of responses) {
    fetchMock.mockResolvedValueOnce(response)
  }
  const sleep = vi.fn<(ms: number) => Promise<unknown>>(() => Promise.resolve())
  const model = createOpenAiCompatibleModel({
    baseUrl: 'https://api.example.com/openai/v1/',
    apiKey: 'test-key',
    model: 'openai/gpt-oss-20b',
    reasoningEffort: 'low',
    fetch: fetchMock,
    sleep,
  })
  return { model, fetchMock, sleep }
}

function sentRequest(fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) {
  const [url, init] = fetchMock.mock.calls[0] ?? []
  const body = typeof init?.body === 'string' ? init.body : '{}'
  return { url, init, body: JSON.parse(body) as Record<string, unknown> }
}

describe('createOpenAiCompatibleModel', () => {
  it('returns the reply content and token usage', async () => {
    const { model } = setup([completion('{"action":"click"}')])

    await expect(model.complete(MESSAGES)).resolves.toEqual({
      content: '{"action":"click"}',
      usage: { promptTokens: 120, completionTokens: 30, totalTokens: 150 },
    })
  })

  it('posts to chat/completions with the key, model and strict schema', async () => {
    const { model, fetchMock } = setup([completion('{}')])

    await model.complete(MESSAGES)

    const { url, init, body } = sentRequest(fetchMock)
    expect(url).toBe('https://api.example.com/openai/v1/chat/completions')
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-key' })
    expect(body).toMatchObject({
      model: 'openai/gpt-oss-20b',
      messages: MESSAGES,
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'agent_action', strict: true },
      },
    })
  })

  it('waits for retry-after and retries after a 429', async () => {
    const { model, fetchMock, sleep } = setup([
      new Response('rate limited', {
        status: 429,
        headers: { 'retry-after': '7' },
      }),
      completion('{}'),
    ])

    await model.complete(MESSAGES)

    expect(sleep).toHaveBeenCalledWith(7_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('stops retrying after maxRetries and reports the error', async () => {
    const limited = () =>
      new Response('rate limited', {
        status: 429,
        headers: { 'retry-after': '1' },
      })
    const { model, fetchMock } = setup([
      limited(),
      limited(),
      limited(),
      limited(),
    ])

    await expect(model.complete(MESSAGES)).rejects.toThrow(
      'Model API returned 429: rate limited',
    )
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('reports other HTTP errors with their body', async () => {
    const { model } = setup([new Response('invalid api key', { status: 401 })])

    await expect(model.complete(MESSAGES)).rejects.toThrow(
      'Model API returned 401: invalid api key',
    )
  })

  // Error bodies like those Groq returned for gpt-oss in real runs.
  it.each([
    ['tool_use_failed', 'You called a tool.'],
    ['output_parse_failed', 'Your reply was not JSON that matches the schema.'],
    [
      'json_validate_failed',
      'Your reply was not JSON that matches the schema.',
    ],
  ])(
    'reports %s as an invalid reply, so the model can try again',
    async (code, message) => {
      const body = JSON.stringify({
        error: {
          message: 'The model generated output that could not be parsed.',
          type: 'invalid_request_error',
          code,
          failed_generation: 'We need to fill the password then click.',
        },
      })
      const { model } = setup([new Response(body, { status: 400 })])

      const error: unknown = await model
        .complete(MESSAGES)
        .catch((e: unknown) => e)
      expect(error).toBeInstanceOf(InvalidModelReplyError)
      expect(String(error)).toContain(message)
    },
  )

  it('treats any other 400 error as a failed request', async () => {
    const body = JSON.stringify({ error: { code: 'model_not_found' } })
    const { model } = setup([new Response(body, { status: 400 })])

    const error: unknown = await model
      .complete(MESSAGES)
      .catch((e: unknown) => e)
    expect(error).not.toBeInstanceOf(InvalidModelReplyError)
    expect(String(error)).toContain('Model API returned 400')
  })

  it('rejects a response without choices', async () => {
    const { model } = setup([
      new Response(JSON.stringify({ choices: [], usage: {} }), { status: 200 }),
    ])

    await expect(model.complete(MESSAGES)).rejects.toThrow(
      'Unexpected model API response',
    )
  })
})
