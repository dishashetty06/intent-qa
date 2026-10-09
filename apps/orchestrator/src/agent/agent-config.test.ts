import { describe, expect, it } from 'vitest'
import { loadAgentConfig } from './agent-config.ts'

describe('loadAgentConfig', () => {
  it('uses Groq and gpt-oss-20b by default', () => {
    expect(loadAgentConfig({ LLM_API_KEY: 'key' })).toEqual({
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'key',
      model: 'openai/gpt-oss-20b',
      secrets: {},
    })
  })

  it('reads the model settings', () => {
    expect(
      loadAgentConfig({
        LLM_API_KEY: 'key',
        LLM_BASE_URL: 'https://api.cerebras.ai/v1',
        LLM_MODEL: 'gpt-oss-120b',
        LLM_REASONING_EFFORT: 'low',
      }),
    ).toMatchObject({
      baseUrl: 'https://api.cerebras.ai/v1',
      model: 'gpt-oss-120b',
      reasoningEffort: 'low',
    })
  })

  it('collects SECRET_ variables as lower-case placeholder names', () => {
    expect(
      loadAgentConfig({
        LLM_API_KEY: 'key',
        SECRET_PASSWORD: 'Pipeline#2026',
        SECRET_EMPTY: '',
        OTHER: 'ignored',
      }).secrets,
    ).toEqual({ password: 'Pipeline#2026' })
  })

  it('explains a missing API key', () => {
    expect(() => loadAgentConfig({})).toThrow(/LLM_API_KEY/)
  })

  it('rejects an invalid base URL', () => {
    expect(() =>
      loadAgentConfig({ LLM_API_KEY: 'key', LLM_BASE_URL: 'groq' }),
    ).toThrow(/LLM_BASE_URL/)
  })
})
