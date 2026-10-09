import { describe, expect, it } from 'vitest'
import {
  buildMessages,
  describeAction,
  SYSTEM_PROMPT,
  type PromptInput,
} from './prompt.ts'

const INPUT: PromptInput = {
  intent: {
    goal: 'Sign in as analyst@example.com with password {{password}}.',
    expectedOutcomes: ['Pipelines'],
  },
  allowedFiles: ['customers-clean.csv'],
  history: [],
  observation: {
    url: 'http://localhost:5181/login',
    title: 'Sign in · Pipeline Console',
    snapshot: '- button "Sign in" [ref=e17]',
  },
}

function userMessage(input: PromptInput): string {
  const message = buildMessages(input)[1]
  if (!message) {
    throw new Error('No user message')
  }
  return message.content
}

describe('buildMessages', () => {
  it('sends the system rules first and one user message', () => {
    const messages = buildMessages(INPUT)

    expect(messages.map((message) => message.role)).toEqual(['system', 'user'])
    expect(messages[0]?.content).toBe(SYSTEM_PROMPT)
  })

  it('includes the intent, outcomes, files, page and snapshot', () => {
    const user = userMessage(INPUT)

    expect(user).toContain(
      'Intent: Sign in as analyst@example.com with password {{password}}.',
    )
    expect(user).toContain('Expected outcomes:\n- Pipelines')
    expect(user).toContain('Allowed files:\n- customers-clean.csv')
    expect(user).toContain('Steps so far:\nNone yet.')
    expect(user).toContain(
      'Current page: Sign in · Pipeline Console (http://localhost:5181/login)\n- button "Sign in" [ref=e17]',
    )
  })

  it('summarizes earlier steps in one line each', () => {
    const user = userMessage({
      ...INPUT,
      history: [
        {
          thought: 'Fill the email.',
          action: { type: 'fill', ref: 'e13', value: 'analyst@example.com' },
          result: { ok: true, message: 'Filled e13.' },
        },
        {
          thought: 'Submit.',
          action: { type: 'click', ref: 'e99' },
          result: { ok: false, message: 'No element with ref e99.' },
        },
      ],
    })

    expect(user).toContain(
      'Steps so far:\n1. fill e13 with "analyst@example.com" -> OK: Filled e13.\n2. click e99 -> FAILED: No element with ref e99.',
    )
  })

  it('asks again after an invalid reply, naming the problem', () => {
    const user = userMessage({ ...INPUT, invalidReply: 'click needs a ref' })

    expect(user).toMatch(
      /\nYour last reply was invalid: click needs a ref\nReply again with one valid action\.$/,
    )
  })

  it('adds no correction when the last reply was valid', () => {
    expect(userMessage(INPUT)).not.toContain('invalid')
  })

  it('shows "none" when there are no allowed files', () => {
    expect(userMessage({ ...INPUT, allowedFiles: [] })).toContain(
      'Allowed files:\n- none',
    )
  })
})

describe('describeAction', () => {
  it.each([
    [{ type: 'click', ref: 'e1' } as const, 'click e1'],
    [
      { type: 'upload', ref: 'e9', file: 'a.csv' } as const,
      'upload a.csv into e9',
    ],
    [
      { type: 'assert', text: 'Run succeeded' } as const,
      'assert "Run succeeded"',
    ],
    [{ type: 'finish', verdict: 'PASS', reason: 'ok' } as const, 'finish PASS'],
  ])('describes %o', (action, text) => {
    expect(describeAction(action)).toBe(text)
  })
})
