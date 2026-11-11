import { parseArgs } from 'node:util'

export const USAGE = [
  'Usage:',
  '  pnpm agent:run --url <target URL> --intent <intent file> [--out <folder>] [--headed]',
  '  pnpm agent:run --url <target URL> --goal "<what to do>" --expect "<text>" [--expect "<text>" ...] [--out <folder>] [--headed]',
].join('\n')

/** Where the test comes from: an intent file, or a query typed by the user. */
export type IntentSource =
  | { kind: 'file'; path: string }
  | { kind: 'query'; goal: string; expectedOutcomes: string[] }

export interface RunArgs {
  url: string
  intent: IntentSource
  out?: string
  headed: boolean
}

export type ParsedRunArgs =
  { ok: true; args: RunArgs } | { ok: false; error: string }

function failure(error: string): ParsedRunArgs {
  return { ok: false, error }
}

/** Reads the command-line options of `agent:run`. */
export function parseRunArgs(argv: readonly string[]): ParsedRunArgs {
  let values
  try {
    ;({ values } = parseArgs({
      args: [...argv],
      options: {
        url: { type: 'string' },
        intent: { type: 'string' },
        goal: { type: 'string' },
        expect: { type: 'string', multiple: true },
        out: { type: 'string' },
        headed: { type: 'boolean', default: false },
      },
    }))
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error))
  }

  const { url, intent, goal, out, headed } = values
  const expected = values.expect ?? []

  if (url === undefined) {
    return failure('--url is required.')
  }
  if (!URL.canParse(url)) {
    return failure(`--url is not a valid URL: ${url}`)
  }
  if (intent !== undefined && goal !== undefined) {
    return failure('Use either --intent or --goal, not both.')
  }
  if (intent === undefined && goal === undefined) {
    return failure('Give the test with --intent <file> or --goal "<text>".')
  }
  if (intent !== undefined && expected.length > 0) {
    return failure(
      '--expect works only with --goal. An intent file lists its own expected outcomes.',
    )
  }
  if (goal !== undefined && expected.length === 0) {
    return failure(
      '--goal needs at least one --expect "<text that must be visible>".',
    )
  }

  const source: IntentSource =
    intent === undefined
      ? { kind: 'query', goal: goal ?? '', expectedOutcomes: expected }
      : { kind: 'file', path: intent }

  return {
    ok: true,
    args: {
      url,
      intent: source,
      ...(out === undefined ? {} : { out }),
      headed,
    },
  }
}
