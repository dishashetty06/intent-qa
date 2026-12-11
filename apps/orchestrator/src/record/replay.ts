import { join } from 'node:path'
import type { Page } from 'playwright'
import type { Action } from '../agent/actions.ts'
import { evaluateChecklist, type AssertRecord } from '../agent/checklist.ts'
import {
  execute,
  type ActionResult,
  type ExecutorOptions,
} from '../agent/executor.ts'
import {
  DEFAULT_SETTLE,
  waitForStablePage,
  type SettleOptions,
} from '../agent/observer.ts'
import { describeStep, type RecordedStep, type Recording } from './recording.ts'
import {
  describeTarget,
  locatorFor,
  type ElementTarget,
} from './snapshot-target.ts'

export interface ReplayOptions {
  page: Page
  recording: Recording
  /** The app under test, for example http://localhost:5181. */
  targetUrl: string
  executor: ExecutorOptions
  settle?: SettleOptions
  /** When set, a screenshot of each replayed step is saved here. */
  screenshotDir?: string
  onStep?: (step: ReplayStep) => void
  /** Called on the settled page before each step, with its 1-based index. */
  beforeStep?: (index: number) => Promise<void>
}

export interface ReplayStep {
  /** 1 for the first recorded step. */
  index: number
  /** For example `fill textbox "Email"`. */
  description: string
  result: ActionResult
  durationMs: number
  screenshot?: string
}

/**
 * - passed: every step worked and every expected outcome was seen in order.
 * - failed: a step failed, or an expected outcome was not seen.
 * - blocked: the target app could not be opened.
 */
export type ReplayOutcome = 'passed' | 'failed' | 'blocked'

export interface ReplayResult {
  outcome: ReplayOutcome
  reason: string
  steps: ReplayStep[]
  /** The 1-based index of the step that failed, or null. */
  failedAt: number | null
  /** Every assert the replay made, for the checklist. */
  asserts: AssertRecord[]
  durationMs: number
}

/** The step as an agent action, with its target's description as the ref. */
function toAction(step: RecordedStep): Action {
  switch (step.type) {
    case 'click':
      return { type: 'click', ref: describeTarget(step.target) }
    case 'fill':
      return {
        type: 'fill',
        ref: describeTarget(step.target),
        value: step.value,
      }
    case 'upload':
      return {
        type: 'upload',
        ref: describeTarget(step.target),
        file: step.file,
      }
    case 'press':
      return {
        type: 'press',
        ref: describeTarget(step.target),
        key: step.key,
      }
    case 'assert':
      return { type: 'assert', text: step.text }
  }
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.split('\n')[0] ?? message
}

/**
 * Replays a recording with no model calls. It uses the agent's executor, so a
 * replayed step behaves exactly like the agent's step, and it stops at the
 * first step that fails.
 */
export async function replayRecording(
  options: ReplayOptions,
): Promise<ReplayResult> {
  const { page, recording } = options
  const settle = options.settle ?? DEFAULT_SETTLE
  const started = Date.now()
  const steps: ReplayStep[] = []
  const asserts: AssertRecord[] = []
  const result = (
    outcome: ReplayOutcome,
    reason: string,
    failedAt: number | null,
  ): ReplayResult => ({
    outcome,
    reason,
    steps,
    failedAt,
    asserts,
    durationMs: Date.now() - started,
  })

  const start = new URL(recording.startPath, options.targetUrl).href
  try {
    await page.goto(start)
    await waitForStablePage(page, settle)
  } catch (error) {
    return result('blocked', `Cannot open ${start}: ${firstLine(error)}`, null)
  }

  // The executor finds elements by ref. Here a ref is the description of a
  // recorded target, which this map turns into a role locator.
  const targets = new Map<string, ElementTarget>()
  for (const step of recording.steps) {
    if (step.type !== 'assert') {
      targets.set(describeTarget(step.target), step.target)
    }
  }
  const locate = (ref: string) => {
    const target = targets.get(ref)
    if (target === undefined) {
      throw new Error(`No recorded target ${ref}`)
    }
    return locatorFor(page, target)
  }

  for (const [position, step] of recording.steps.entries()) {
    const index = position + 1
    await options.beforeStep?.(index)
    const stepStarted = Date.now()
    const outcome = await execute(
      page,
      toAction(step),
      options.executor,
      locate,
    )
    if (outcome.ok && step.type !== 'assert') {
      await waitForStablePage(page, settle)
    }

    let screenshot: string | undefined
    if (options.screenshotDir !== undefined) {
      screenshot = join(
        options.screenshotDir,
        `replay-${String(index).padStart(2, '0')}.png`,
      )
      await page.screenshot({ path: screenshot })
    }

    const replayed: ReplayStep = {
      index,
      description: describeStep(step),
      result: outcome,
      durationMs: Date.now() - stepStarted,
      ...(screenshot === undefined ? {} : { screenshot }),
    }
    steps.push(replayed)
    options.onStep?.(replayed)
    if (step.type === 'assert') {
      asserts.push({ text: step.text, ok: outcome.ok })
    }
    if (!outcome.ok) {
      return result(
        'failed',
        `Step ${String(index)} failed: ${replayed.description}. ${outcome.message}`,
        index,
      )
    }
  }

  const missing = evaluateChecklist(recording.expectedOutcomes, asserts).find(
    (state) => state.status !== 'passed',
  )
  if (missing !== undefined) {
    return result(
      'failed',
      `Every step worked, but "${missing.text}" was never seen.`,
      recording.steps.length + 1,
    )
  }
  return result('passed', 'Every step worked and every outcome was seen.', null)
}
