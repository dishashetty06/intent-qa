import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import type { Recording } from '../record/recording.ts'
import { loadRecording } from '../record/save.ts'

/** Where `pnpm agent:record` keeps the recordings. */
export const RECORDED_DIR = fileURLToPath(
  new URL('../../../baseline-e2e/recorded/', import.meta.url),
)

export interface ReplayArgs {
  url: string
  recordings: Recording[]
  /** The output folder, resolved, or undefined for the default. */
  out: string | undefined
}

/**
 * Reads `--url <target> [--recording <file> ...] [--out <folder>]`, the
 * arguments of the commands that replay recordings with no model. Without
 * `--recording` it loads every recording in RECORDED_DIR. Throws an Error
 * with a message for the user when an argument is wrong.
 */
export function readReplayArgs(
  argv: readonly string[],
  startDir: string,
  recordedDir = RECORDED_DIR,
): ReplayArgs {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      url: { type: 'string' },
      recording: { type: 'string', multiple: true },
      out: { type: 'string' },
    },
  })
  const { url } = values
  if (url === undefined || !URL.canParse(url)) {
    throw new Error('--url <target URL> is required.')
  }

  const paths =
    values.recording?.map((path) => resolve(startDir, path)) ??
    readdirSync(recordedDir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map((name) => join(recordedDir, name))
  if (paths.length === 0) {
    throw new Error(`No recordings found in ${recordedDir}.`)
  }

  return {
    url,
    recordings: paths.map(loadRecording),
    out: values.out === undefined ? undefined : resolve(startDir, values.out),
  }
}
