import type { Action } from './actions.ts'
import type { OutcomeState } from './checklist.ts'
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
  /** The checklist of expected outcomes, as it stands at this step. */
  outcomes: readonly OutcomeState[]
  allowedFiles: readonly string[]
  history: readonly StepRecord[]
  /**
   * Steps that a recorded test did before the agent took over, each as one
   * line with its result. Shown before the agent's own steps.
   */
  replayedSteps?: readonly string[]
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
6. The expected outcomes are a checklist in order. Assert only the outcome marked [next], with its exact text, and only after you did the action that makes it appear. An assert of any other outcome does not count.
7. If an assert fails, take the next action toward the goal, then assert again.
8. Finish with PASS only when every outcome is marked [passed].
9. Finish with FAIL only when the app does not behave as the intent describes, and give the reason. Do not finish with FAIL because the current page does not show what you need yet. Take the next action toward the goal instead.
10. If an action fails, read the result and try a different action. Do not repeat the same action.

Actions:
- click: ref
- fill: ref, value
- upload: ref, file
- press: ref, value (the key: Enter, Escape or Tab)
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
    case 'press':
      return `press ${action.key} in ${action.ref}`
    case 'assert':
      return `assert "${action.text}"`
    case 'finish':
      return `finish ${action.verdict}`
  }
}

function describeHistory(
  replayed: readonly string[],
  history: readonly StepRecord[],
): string {
  const lines = [
    ...replayed.map((line) => `(replayed) ${line}`),
    ...history.map(
      (step) =>
        `${describeAction(step.action)} -> ${step.result.ok ? 'OK' : 'FAILED'}: ${step.result.message}`,
    ),
  ]
  if (lines.length === 0) {
    return 'None yet.'
  }
  return lines.map((line, index) => `${String(index + 1)}. ${line}`).join('\n')
}

function bulletList(items: readonly string[]): string {
  return items.length === 0
    ? '- none'
    : items.map((item) => `- ${item}`).join('\n')
}

function describeOutcome(outcome: OutcomeState): string {
  switch (outcome.status) {
    case 'passed':
      return `[passed] ${outcome.text}`
    case 'next':
      return outcome.failedAttempts === 0
        ? `[next] ${outcome.text}`
        : `[next, ${String(outcome.failedAttempts)} failed checks] ${outcome.text}`
    case 'pending':
      return `[later] ${outcome.text}`
  }
}

function describeChecklist(outcomes: readonly OutcomeState[]): string {
  return outcomes
    .map(
      (outcome, index) => `${String(index + 1)}. ${describeOutcome(outcome)}`,
    )
    .join('\n')
}

/**
 * Builds the messages for one step. Only the current snapshot is sent: earlier
 * steps appear as one-line summaries, which keeps each request small.
 */
export function buildMessages({
  intent,
  outcomes,
  allowedFiles,
  history,
  replayedSteps = [],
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
    'Expected outcomes, in order:',
    describeChecklist(outcomes),
    '',
    'Allowed files:',
    bulletList(allowedFiles),
    '',
    replayedSteps.length === 0
      ? 'Steps so far:'
      : 'Steps so far. A recorded test did the replayed steps. It stopped when a step failed, so continue from the current page:',
    describeHistory(replayedSteps, history),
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
