import { describe, expect, it } from 'vitest'
import {
  modelReplyJsonSchema,
  parseDecision,
  type ModelReply,
} from './actions.ts'

const EMPTY_REPLY: ModelReply = {
  thought: 'Next step.',
  action: 'click',
  ref: null,
  value: null,
  file: null,
  text: null,
  verdict: null,
  reason: null,
}

function reply(fields: Partial<ModelReply>): ModelReply {
  return { ...EMPTY_REPLY, ...fields }
}

describe('parseDecision', () => {
  it.each([
    [reply({ action: 'click', ref: 'e5' }), { type: 'click', ref: 'e5' }],
    [
      reply({ action: 'fill', ref: 'e3', value: 'ana' }),
      { type: 'fill', ref: 'e3', value: 'ana' },
    ],
    [
      reply({ action: 'upload', ref: 'e9', file: 'a.csv' }),
      { type: 'upload', ref: 'e9', file: 'a.csv' },
    ],
    [
      reply({ action: 'press', ref: 'e4', value: 'Enter' }),
      { type: 'press', ref: 'e4', key: 'Enter' },
    ],
    [
      reply({ action: 'assert', text: 'Run succeeded' }),
      { type: 'assert', text: 'Run succeeded' },
    ],
    [
      reply({ action: 'finish', verdict: 'PASS', reason: 'Done.' }),
      { type: 'finish', verdict: 'PASS', reason: 'Done.' },
    ],
  ])('accepts a valid %s reply', (raw, action) => {
    expect(parseDecision(raw)).toEqual({
      ok: true,
      decision: { thought: 'Next step.', action },
    })
  })

  it('accepts only the allowed keys for press', () => {
    expect(
      parseDecision(reply({ action: 'press', ref: 'e4', value: 'Control+A' })),
    ).toEqual({
      ok: false,
      error: 'press needs a value of Enter, Escape, Tab',
    })
    expect(
      parseDecision(reply({ action: 'press', ref: null, value: 'Enter' })),
    ).toEqual({ ok: false, error: 'press needs a ref' })
  })

  it('allows an empty value, which clears a field', () => {
    expect(
      parseDecision(reply({ action: 'fill', ref: 'e3', value: '' })),
    ).toMatchObject({ ok: true })
  })

  it.each([
    [reply({ action: 'click' }), 'click needs a ref'],
    [reply({ action: 'fill', ref: 'e3' }), 'fill needs a value'],
    [reply({ action: 'upload', ref: 'e9' }), 'upload needs a file'],
    [reply({ action: 'assert', text: '  ' }), 'assert needs a text'],
    [reply({ action: 'finish', reason: 'Done.' }), 'finish needs a verdict'],
    [reply({ action: 'finish', verdict: 'FAIL' }), 'finish needs a reason'],
    [
      reply({ action: 'click', ref: 'e5', thought: '' }),
      'thought must not be empty',
    ],
  ])('explains a reply that misses a field: %#', (raw, error) => {
    expect(parseDecision(raw)).toEqual({ ok: false, error })
  })

  it.each([
    ['email', 'click'],
    ['#login-email', 'fill'],
    ['ref=e13', 'upload'],
  ] as const)(
    'rejects the ref "%s", which is not from a snapshot',
    (ref, action) => {
      const result = parseDecision(
        reply({ action, ref, value: 'x', file: 'a.csv' }),
      )

      expect(result).toEqual({
        ok: false,
        error: `${action} needs a ref from the snapshot, such as "e13", not "${ref}"`,
      })
    },
  )

  it('accepts a ref of an element inside an iframe', () => {
    expect(
      parseDecision(reply({ action: 'click', ref: 'f1e3' })),
    ).toMatchObject({ ok: true })
  })

  it('rejects an unknown action', () => {
    const result = parseDecision({ ...EMPTY_REPLY, action: 'scroll' })

    expect(result.ok).toBe(false)
  })

  it('rejects extra fields', () => {
    const result = parseDecision({ ...EMPTY_REPLY, ref: 'e5', selector: '#x' })

    expect(result.ok).toBe(false)
  })

  it('rejects a reply that is not an object', () => {
    expect(parseDecision('click e5').ok).toBe(false)
  })
})

describe('modelReplyJsonSchema', () => {
  // Groq's strict mode needs a closed object with every property required.
  it('meets the strict structured output rules', () => {
    const schema = modelReplyJsonSchema()
    const properties = Object.keys(schema.properties as object)

    expect(schema.type).toBe('object')
    expect(schema.additionalProperties).toBe(false)
    expect(schema.required).toEqual(properties)
    expect(schema).not.toHaveProperty('$schema')
    expect(JSON.stringify(schema)).not.toMatch(/"(oneOf|allOf|minLength)"/)
  })
})
