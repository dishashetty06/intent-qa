import { describe, expect, it } from 'vitest'
import { DEFAULT_SIGNED_IN_PATH, getRedirectPath } from './redirect'

describe('getRedirectPath', () => {
  it('returns the requested same-site path', () => {
    expect(getRedirectPath({ from: '/runs' })).toBe('/runs')
  })

  it.each([
    ['no state', null],
    ['state without from', {}],
    ['a non-string from', { from: 42 }],
    ['a relative path', { from: 'runs' }],
    ['a protocol-relative URL', { from: '//evil.example.com' }],
    ['an absolute URL', { from: 'https://evil.example.com' }],
  ])('falls back to the default path for %s', (_case, state) => {
    expect(getRedirectPath(state)).toBe(DEFAULT_SIGNED_IN_PATH)
  })
})
