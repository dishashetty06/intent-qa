import { describe, expect, it } from 'vitest'
import { redactSecrets, resolveSecrets } from './secrets.ts'

const secrets = { password: 'p4ss', user: 'ana' }

describe('resolveSecrets', () => {
  it('replaces every known placeholder', () => {
    expect(resolveSecrets('{{user}}:{{password}}', secrets)).toEqual({
      ok: true,
      value: 'ana:p4ss',
    })
  })

  it('leaves text without placeholders unchanged', () => {
    expect(resolveSecrets('plain', secrets)).toEqual({
      ok: true,
      value: 'plain',
    })
  })

  it('names unknown placeholders', () => {
    expect(resolveSecrets('{{token}}', secrets)).toEqual({
      ok: false,
      error: 'Unknown placeholder {{token}}',
    })
  })
})

describe('redactSecrets', () => {
  it('replaces every secret value with its placeholder', () => {
    expect(
      redactSecrets('- textbox "Password" [ref=e3]: p4ss', {
        password: 'p4ss',
      }),
    ).toBe('- textbox "Password" [ref=e3]: {{password}}')
  })

  it('replaces every occurrence', () => {
    expect(redactSecrets('p4ss and p4ss', { password: 'p4ss' })).toBe(
      '{{password}} and {{password}}',
    )
  })

  it('replaces a longer secret before a shorter one inside it', () => {
    expect(redactSecrets('key: abc123', { short: 'abc', long: 'abc123' })).toBe(
      'key: {{long}}',
    )
  })

  it('ignores empty secret values', () => {
    expect(redactSecrets('text', { empty: '' })).toBe('text')
  })

  it('undoes resolveSecrets', () => {
    const resolved = resolveSecrets('{{user}} / {{password}}', secrets)

    expect(resolved.ok && redactSecrets(resolved.value, secrets)).toBe(
      '{{user}} / {{password}}',
    )
  })
})
