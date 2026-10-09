import { describe, expect, it } from 'vitest'
import { refOf } from './test-helpers.ts'

describe('refOf', () => {
  it('finds a ref right after the name', () => {
    expect(refOf('- button "Save" [ref=e4]', 'button "Save"')).toBe('e4')
  })

  it('skips attributes between the name and the ref', () => {
    expect(
      refOf('- button "Sign in" [active] [ref=e8]', 'button "Sign in"'),
    ).toBe('e8')
    expect(refOf('- heading "Runs" [level=1] [ref=e2]', 'heading "Runs"')).toBe(
      'e2',
    )
  })

  it('treats special characters in the name literally', () => {
    expect(refOf('- link "C++ (beta)" [ref=e9]', 'link "C++ (beta)"')).toBe(
      'e9',
    )
  })

  it('throws when the element is missing', () => {
    expect(() => refOf('- button "Save" [ref=e4]', 'button "Load"')).toThrow(
      'No ref for button "Load"',
    )
  })
})
