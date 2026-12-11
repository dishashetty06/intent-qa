import { describe, expect, it } from 'vitest'
import { describeAgentStep } from './describe-step.ts'

const SNAPSHOT = [
  '- main [ref=e33]:',
  '  - textbox "Email address" [ref=e13]',
  '  - button "Log in" [ref=e17]',
  '  - link "Upload data" [ref=e61] [cursor=pointer]:',
  '  - link "Upload data" [ref=e89] [cursor=pointer]:',
  '  - button "Choose file" [ref=e95]',
  '  - row [ref=e118]:',
  '    - cell "customers-clean.csv" [ref=e120]',
].join('\n')

describe('describeAgentStep', () => {
  it('names the element instead of its ref', () => {
    expect(describeAgentStep({ type: 'click', ref: 'e17' }, SNAPSHOT)).toBe(
      'click button "Log in"',
    )
    expect(
      describeAgentStep(
        { type: 'fill', ref: 'e13', value: 'analyst@example.com' },
        SNAPSHOT,
      ),
    ).toBe('fill textbox "Email address" with "analyst@example.com"')
    expect(
      describeAgentStep(
        { type: 'upload', ref: 'e95', file: 'customers-clean.csv' },
        SNAPSHOT,
      ),
    ).toBe('upload customers-clean.csv with button "Choose file"')
  })

  it('names the element of a key press', () => {
    expect(
      describeAgentStep({ type: 'press', ref: 'e13', key: 'Enter' }, SNAPSHOT),
    ).toBe('press Enter in textbox "Email address"')
  })

  it('tells apart elements with the same name', () => {
    expect(describeAgentStep({ type: 'click', ref: 'e89' }, SNAPSHOT)).toBe(
      'click link "Upload data" (number 2)',
    )
  })

  it('names elements that are not controls, such as table cells', () => {
    expect(describeAgentStep({ type: 'click', ref: 'e120' }, SNAPSHOT)).toBe(
      'click cell "customers-clean.csv"',
    )
    expect(describeAgentStep({ type: 'click', ref: 'e118' }, SNAPSHOT)).toBe(
      'click row',
    )
  })

  it('keeps the ref when the snapshot does not have it', () => {
    expect(describeAgentStep({ type: 'click', ref: 'e999' }, SNAPSHOT)).toBe(
      'click e999',
    )
  })

  it('describes asserts and finish as before', () => {
    expect(
      describeAgentStep({ type: 'assert', text: 'Welcome' }, SNAPSHOT),
    ).toBe('assert "Welcome"')
  })
})
