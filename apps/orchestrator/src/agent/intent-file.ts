import { readFileSync } from 'node:fs'
import { z } from 'zod'
import type { Intent } from './prompt.ts'

const intentSchema = z.strictObject({
  id: z.string().min(1),
  goal: z.string().min(1),
  expectedOutcomes: z.array(z.string().min(1)).min(1),
})

export interface IntentFile extends Intent {
  id: string
}

/**
 * Checks an intent, whether it comes from a file or from the command line.
 * `source` names where it came from, for the error message.
 */
export function parseIntent(raw: unknown, source: string): IntentFile {
  const result = intentSchema.safeParse(raw)
  if (!result.success) {
    throw new Error(
      `Invalid intent from ${source}:\n${z.prettifyError(result.error)}`,
    )
  }
  return result.data
}

/** Reads and checks an intent file, such as experiments/intents/S1.json. */
export function loadIntentFile(path: string): IntentFile {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(
      `Cannot read intent file ${path}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
  return parseIntent(raw, path)
}
