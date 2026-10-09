import { describe, expect, it } from 'vitest'
import { parseRunArgs } from './run-args.ts'

const URL_ARGS = ['--url', 'http://localhost:5181']

describe('parseRunArgs', () => {
  it('reads an intent file', () => {
    expect(
      parseRunArgs([...URL_ARGS, '--intent', 'experiments/intents/S1.json']),
    ).toEqual({
      ok: true,
      args: {
        url: 'http://localhost:5181',
        intent: { kind: 'file', path: 'experiments/intents/S1.json' },
        headed: false,
      },
    })
  })

  it('reads a typed query with several expected outcomes, in order', () => {
    expect(
      parseRunArgs([
        ...URL_ARGS,
        '--goal',
        'Sign in with the password {{password}}. Then sign out.',
        '--expect',
        'Choose a pipeline to upload data into.',
        '--expect',
        'Sign in to Pipeline Console.',
        '--headed',
        '--out',
        'runs/demo',
      ]),
    ).toEqual({
      ok: true,
      args: {
        url: 'http://localhost:5181',
        intent: {
          kind: 'query',
          goal: 'Sign in with the password {{password}}. Then sign out.',
          expectedOutcomes: [
            'Choose a pipeline to upload data into.',
            'Sign in to Pipeline Console.',
          ],
        },
        out: 'runs/demo',
        headed: true,
      },
    })
  })

  it.each([
    [['--intent', 'S1.json'], '--url is required.'],
    [
      ['--url', 'localhost', '--intent', 'S1.json'],
      '--url is not a valid URL: localhost',
    ],
    [[...URL_ARGS], 'Give the test with --intent <file> or --goal "<text>".'],
    [
      [...URL_ARGS, '--intent', 'S1.json', '--goal', 'Sign in.'],
      'Use either --intent or --goal, not both.',
    ],
    [
      [...URL_ARGS, '--goal', 'Sign in.'],
      '--goal needs at least one --expect "<text that must be visible>".',
    ],
    [
      [...URL_ARGS, '--intent', 'S1.json', '--expect', 'Welcome'],
      '--expect works only with --goal. An intent file lists its own expected outcomes.',
    ],
  ])('explains a wrong command: %j', (argv, error) => {
    expect(parseRunArgs(argv)).toEqual({ ok: false, error })
  })

  it('reports an unknown option', () => {
    expect(parseRunArgs([...URL_ARGS, '--goals', 'x'])).toEqual({
      ok: false,
      error: expect.stringContaining("Unknown option '--goals'") as string,
    })
  })
})
