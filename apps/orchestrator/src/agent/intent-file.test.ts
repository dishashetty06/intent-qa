import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { loadIntentFile } from './intent-file.ts'

const dir = mkdtempSync(join(tmpdir(), 'intent-files-'))

function write(name: string, content: string): string {
  const path = join(dir, name)
  writeFileSync(path, content)
  return path
}

describe('loadIntentFile', () => {
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('reads a valid intent file', () => {
    const path = write(
      'ok.json',
      JSON.stringify({
        id: 'S1',
        goal: 'Sign in.',
        expectedOutcomes: ['Welcome'],
      }),
    )

    expect(loadIntentFile(path)).toEqual({
      id: 'S1',
      goal: 'Sign in.',
      expectedOutcomes: ['Welcome'],
    })
  })

  it('rejects an intent without expected outcomes', () => {
    const path = write(
      'empty.json',
      JSON.stringify({ id: 'S1', goal: 'Sign in.', expectedOutcomes: [] }),
    )

    expect(() => loadIntentFile(path)).toThrow(/Invalid intent from/)
  })

  it('reports a file that is not JSON', () => {
    const path = write('broken.json', '{ not json')

    expect(() => loadIntentFile(path)).toThrow(/Cannot read intent file/)
  })

  it('accepts every committed scenario intent', () => {
    const intentsDir = fileURLToPath(
      new URL('../../../../experiments/intents/', import.meta.url),
    )
    const files = readdirSync(intentsDir).filter((name) =>
      name.endsWith('.json'),
    )

    expect(files).toHaveLength(8)
    for (const file of files) {
      expect(loadIntentFile(join(intentsDir, file)).id).toBe(
        file.replace('.json', ''),
      )
    }
  })
})
