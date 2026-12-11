import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readReplayArgs } from './replay-args.ts'

function recording(id: string) {
  return {
    id,
    goal: 'Sign in.',
    expectedOutcomes: ['Welcome'],
    startPath: '/',
    source: { run: 'run-1', model: 'test-model' },
    steps: [{ type: 'assert', text: 'Welcome' }],
  }
}

describe('readReplayArgs', () => {
  let dir: string
  let recordedDir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'replay-args-'))
    recordedDir = join(dir, 'recorded')
    mkdirSync(recordedDir)
    for (const id of ['S2', 'S1']) {
      writeFileSync(
        join(recordedDir, `${id}.json`),
        JSON.stringify(recording(id)),
      )
    }
    writeFileSync(join(recordedDir, 'S1.spec.ts'), '')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('loads every recording of the folder in order by default', () => {
    const args = readReplayArgs(
      ['--url', 'http://localhost:5181'],
      dir,
      recordedDir,
    )

    expect(args.url).toBe('http://localhost:5181')
    expect(args.recordings.map((loaded) => loaded.id)).toEqual(['S1', 'S2'])
    expect(args.out).toBeUndefined()
  })

  it('loads only the named recordings, relative to the start folder', () => {
    const args = readReplayArgs(
      [
        '--url',
        'http://localhost:5181',
        '--recording',
        'recorded/S2.json',
        '--out',
        'results',
      ],
      dir,
      recordedDir,
    )

    expect(args.recordings.map((loaded) => loaded.id)).toEqual(['S2'])
    expect(args.out).toBe(join(dir, 'results'))
  })

  it('needs a valid URL', () => {
    expect(() => readReplayArgs(['--url', 'nope'], dir, recordedDir)).toThrow(
      '--url <target URL> is required.',
    )
  })

  it('needs at least one recording', () => {
    const empty = join(dir, 'empty')
    mkdirSync(empty)

    expect(() =>
      readReplayArgs(['--url', 'http://localhost:5181'], dir, empty),
    ).toThrow('No recordings found')
  })
})
