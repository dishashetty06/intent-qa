import { describe, expect, it } from 'vitest'
import { selectVariants, VARIANTS, variantsNamed } from './variants.ts'

describe('variantsNamed', () => {
  it('returns every variant when no name is given', () => {
    expect(variantsNamed([])).toBe(VARIANTS)
  })

  it('returns the named variants in the given order', () => {
    expect(
      variantsNamed(['M4-retext', 'V0-original']).map((v) => v.name),
    ).toEqual(['M4-retext', 'V0-original'])
  })

  it('rejects an unknown name', () => {
    expect(() => variantsNamed(['M9'])).toThrow('Unknown variant M9.')
  })
})

describe('selectVariants', () => {
  it('reads repeated --variant flags', () => {
    expect(
      selectVariants([
        '--variant',
        'A1-a11y-regression',
        '--variant',
        'M1-rename-ids',
      ]).map((v) => v.name),
    ).toEqual(['A1-a11y-regression', 'M1-rename-ids'])
  })
})
