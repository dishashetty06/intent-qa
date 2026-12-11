import { describe, expect, it } from 'vitest'
import { intentIds, targetsNamed } from './targets.ts'
import { VARIANTS } from './variants.ts'

describe('targetsNamed', () => {
  it('returns the variants of the target app by default', () => {
    expect(targetsNamed([]).map((target) => target.name)).toEqual(
      VARIANTS.map((variant) => variant.name),
    )
  })

  it('finds an external app with its own intents', () => {
    const [react, original] = targetsNamed(['todomvc-react', 'V0-original'])

    expect(react?.intentsDir).toMatch(/intents[\\/]todomvc[\\/]$/)
    expect(react?.howToGet).toBe('pnpm experiment:fetch-external')
    expect(original?.intentsDir).not.toBe(react?.intentsDir)
  })

  it('rejects an unknown name', () => {
    expect(() => targetsNamed(['todomvc-cobol'])).toThrow(
      'Unknown variant or app todomvc-cobol.',
    )
  })
})

describe('intentIds', () => {
  it('lists the TodoMVC intents and not the target app ones', () => {
    const [react] = targetsNamed(['todomvc-react'])

    expect(intentIds(react?.intentsDir ?? '')).toEqual([
      'T1',
      'T2',
      'T3',
      'T4',
      'T5',
    ])
  })
})
