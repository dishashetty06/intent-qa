import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

describe('loadConfig', () => {
  it('applies defaults when variables are not set', () => {
    expect(loadConfig({})).toEqual({
      ORCHESTRATOR_HOST: '127.0.0.1',
      ORCHESTRATOR_PORT: 3100,
      LOG_LEVEL: 'info',
    })
  })

  it('parses the port from a string', () => {
    expect(loadConfig({ ORCHESTRATOR_PORT: '4000' }).ORCHESTRATOR_PORT).toBe(
      4000,
    )
  })

  it('rejects an out-of-range port', () => {
    expect(() => loadConfig({ ORCHESTRATOR_PORT: '70000' })).toThrow(
      /Invalid environment configuration/,
    )
  })

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(
      /Invalid environment configuration/,
    )
  })
})
