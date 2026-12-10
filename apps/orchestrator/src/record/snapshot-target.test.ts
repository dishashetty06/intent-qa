import { describe, expect, it } from 'vitest'
import { parseSnapshotLine, targetOf } from './snapshot-target.ts'

// Shaped like a real snapshot of the target app's Pipelines page.
const SNAPSHOT = [
  '- main [ref=e33]:',
  '  - heading "Pipelines" [level=1] [ref=e34]',
  '  - paragraph [ref=e35]: Choose a pipeline to upload data into.',
  '  - list [ref=e36]:',
  '    - listitem [ref=e37]:',
  '      - heading "Customer Import" [level=2] [ref=e41]',
  '      - link "Upload data" [ref=e61] [cursor=pointer]:',
  '        - /url: /pipelines/customer-import/upload',
  '    - listitem [ref=e62]:',
  '      - heading "Sales Transactions" [level=2] [ref=e66]',
  '      - link "Upload data" [ref=e89] [cursor=pointer]:',
  '  - textbox "Password" [active] [invalid] [ref=e16]',
  '  - button [ref=e90]',
  '  - "button \\"Step 1: start\\" [ref=e91]"',
].join('\n')

describe('parseSnapshotLine', () => {
  it('reads the role, name and ref', () => {
    expect(parseSnapshotLine('  - button "Sign in" [ref=e17]')).toEqual({
      role: 'button',
      name: 'Sign in',
      ref: 'e17',
      attributes: ['ref=e17'],
    })
  })

  it('reads the ref after other attributes', () => {
    expect(
      parseSnapshotLine('- textbox "Password" [active] [invalid] [ref=e16]'),
    ).toEqual({
      role: 'textbox',
      name: 'Password',
      ref: 'e16',
      attributes: ['active', 'invalid', 'ref=e16'],
    })
  })

  it('reads attributes after the ref', () => {
    expect(
      parseSnapshotLine('- generic [ref=e9] [cursor=pointer]: Open'),
    ).toMatchObject({ ref: 'e9', attributes: ['ref=e9', 'cursor=pointer'] })
  })

  it('reads a name with escaped quotes', () => {
    expect(parseSnapshotLine('- link "Say \\"hi\\"" [ref=e3]')).toEqual({
      role: 'link',
      name: 'Say "hi"',
      ref: 'e3',
      attributes: ['ref=e3'],
    })
  })

  it('reads a key that YAML had to quote as a whole', () => {
    expect(
      parseSnapshotLine('- "button \\"Step 1: start\\" [ref=e91]"'),
    ).toEqual({
      role: 'button',
      name: 'Step 1: start',
      ref: 'e91',
      attributes: ['ref=e91'],
    })
  })

  it('reads an element without a name', () => {
    expect(parseSnapshotLine('- paragraph [ref=e35]: Some text')).toEqual({
      role: 'paragraph',
      name: null,
      ref: 'e35',
      attributes: ['ref=e35'],
    })
  })

  it('ignores lines that are not elements', () => {
    expect(parseSnapshotLine('    - /url: /pipelines')).toBeNull()
    expect(parseSnapshotLine('')).toBeNull()
  })
})

describe('targetOf', () => {
  it('describes an element by role and name', () => {
    expect(targetOf(SNAPSHOT, 'e16')).toEqual({
      ok: true,
      target: { role: 'textbox', name: 'Password' },
    })
  })

  it('adds the position when the name is not unique', () => {
    expect(targetOf(SNAPSHOT, 'e61')).toEqual({
      ok: true,
      target: { role: 'link', name: 'Upload data', nth: 0 },
    })
    expect(targetOf(SNAPSHOT, 'e89')).toEqual({
      ok: true,
      target: { role: 'link', name: 'Upload data', nth: 1 },
    })
  })

  it('finds an element in a quoted key', () => {
    expect(targetOf(SNAPSHOT, 'e91')).toEqual({
      ok: true,
      target: { role: 'button', name: 'Step 1: start' },
    })
  })

  it('rejects a ref that is not in the snapshot', () => {
    expect(targetOf(SNAPSHOT, 'e999')).toEqual({
      ok: false,
      error: 'ref e999 is not in the snapshot',
    })
  })

  it('rejects an element that a step cannot act on', () => {
    expect(targetOf(SNAPSHOT, 'e34')).toMatchObject({
      ok: false,
      error: expect.stringContaining('heading') as unknown,
    })
  })

  it('rejects an element without a name', () => {
    expect(targetOf(SNAPSHOT, 'e90')).toMatchObject({
      ok: false,
      error: expect.stringContaining('no accessible name') as unknown,
    })
  })
})
