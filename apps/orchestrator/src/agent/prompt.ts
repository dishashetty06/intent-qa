import type { Action } from './actions.ts'
import type { ActionResult } from './executor.ts'
import type { Observation } from './observer.ts'

/** A test written in plain English. */
export interface Intent {
  goal: string
  /** Texts that must be visible when the goal is reached. */
  expectedOutcomes: string[]
}

export interface StepRecord {
  thought: string
  action: Action
  result: ActionResult
}

export interface ChatMessage {
  role: 'system' | 'user'
  content: string
}

export interface PromptInput {
  intent: Intent
  allowedFiles: readonly string[]
  history: readonly StepRecord[]
  observation: Observation
  /** Why the model's previous reply was rejected, if it was. */
  invalidReply?: string
}

export const SYSTEM_PROMPT = `You are a QA agent. You test a web app by reading its accessibility tree and taking one action at a time.

Rules:
1. Reply with exactly one action as JSON text that matches the schema. Do not call tools. Set every field that the action does not use to null.
2. Use only refs from the current page snapshot, for example "e17". Refs from earlier pages are not valid.
3. Write "thought" as one short sentence that explains why you take this action.
4. If the intent shows a placeholder such as {{password}}, fill the placeholder exactly as written. Never guess a secret.
5. To upload a file, use the action "upload" on the file input. A file input shows in the snapshot as a button named after its label. Use only a file name from the list of allowed files.
6. Use "assert" once for each expected outcome, with the exact text. The outcomes are listed in the order in which they appear, sometimes on different pages. Assert each one while it is on the page, before you go on. Finish with PASS only after every outcome passed its assert.
7. If the app does not behave as the intent describes, finish with FAIL and give the reason.
8. If an action fails, read the result and try a different action. Do not repeat the same action.

Actions:
- click: ref
- fill: ref, value
- upload: ref, file
- assert: text
- finish: verdict ("PASS" or "FAIL"), reason`

export function describeAction(action: Action): string {
  switch (action.type) {
    case 'click':
      return `click ${action.ref}`
    case 'fill':
      return `fill ${action.ref} with "${action.value}"`
    case 'upload':
      return `upload ${action.file} into ${action.ref}`
    case 'assert':
      return `assert "${action.text}"`
    case 'finish':
      return `finish ${action.verdict}`
  }
}

function describeHistory(history: readonly StepRecord[]): string {
  if (history.length === 0) {
    return 'None yet.'
  }
  return history
    .map(
      (step, index) =>
        `${String(index + 1)}. ${describeAction(step.action)} -> ${step.result.ok ? 'OK' : 'FAILED'}: ${step.result.message}`,
    )
    .join('\n')
}

function bulletList(items: readonly string[]): string {
  return items.length === 0
    ? '- none'
    : items.map((item) => `- ${item}`).join('\n')
}

/**
 * Builds the messages for one step. Only the current snapshot is sent: earlier
 * steps appear as one-line summaries, which keeps each request small.
 */
export function buildMessages({
  intent,
  allowedFiles,
  history,
  observation,
  invalidReply,
}: PromptInput): ChatMessage[] {
  const correction =
    invalidReply === undefined
      ? []
      : [
          '',
          `Your last reply was invalid: ${invalidReply}`,
          'Reply again with one valid action.',
        ]
  const user = [
    `Intent: ${intent.goal}`,
    '',
    'Expected outcomes:',
    bulletList(intent.expectedOutcomes),
    '',
    'Allowed files:',
    bulletList(allowedFiles),
    '',
    'Steps so far:',
    describeHistory(history),
    '',
    `Current page: ${observation.title} (${observation.url})`,
    observation.snapshot,
    ...correction,
  ].join('\n')

  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: user },
  ]
}
