import { describe, expect, it } from 'vitest'
import { modelFromEnv } from './model-from-env.ts'

describe('modelFromEnv', () => {
  it('returns null without an API key', () => {
    expect(modelFromEnv({})).toBeNull()
    expect(modelFromEnv({ LLM_API_KEY: '' })).toBeNull()
  })

  it('names the configured model', () => {
    const named = modelFromEnv({ LLM_API_KEY: 'key', LLM_MODEL: 'some/model' })
    expect(named?.name).toBe('some/model')
    expect(typeof named?.model.complete).toBe('function')
  })
})
