import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { toPlaywrightSpec } from './export-spec.ts'
import { recordingSchema, type Recording } from './recording.ts'

export interface SavedFiles {
  json: string
  spec: string
}

/**
 * Saves a recording twice: as `<id>.json`, which a replay reads back, and as
 * `<id>.spec.ts`, a Playwright test that people can read and run.
 */
export function saveRecording(
  recording: Recording,
  outDir: string,
  fixturesDir: string,
): SavedFiles {
  // The fixture folder as a URL relative to the spec, ending in "/".
  const fixturesPath = relative(outDir, fixturesDir)
    .replaceAll('\\', '/')
    .replace(/\/?$/, '/')

  mkdirSync(outDir, { recursive: true })
  const json = join(outDir, `${recording.id}.json`)
  const spec = join(outDir, `${recording.id}.spec.ts`)
  writeFileSync(json, JSON.stringify(recording, null, 2) + '\n')
  writeFileSync(spec, toPlaywrightSpec(recording, { fixturesPath }))
  return { json, spec }
}

/** Reads and checks a recording saved by `saveRecording`. */
export function loadRecording(path: string): Recording {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(
      `Cannot read recording ${path}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
  const result = recordingSchema.safeParse(raw)
  if (!result.success) {
    throw new Error(`Invalid recording ${path}: ${result.error.message}`)
  }
  return result.data
}
