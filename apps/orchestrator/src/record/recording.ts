import { z } from 'zod'
import { PRESS_KEYS } from '../agent/actions.ts'
import { decideVerdict } from '../agent/verdict.ts'
import {
  ACTIONABLE_ROLES,
  describeTarget,
  targetOf,
} from './snapshot-target.ts'

const targetSchema = z.strictObject({
  role: z.enum(ACTIONABLE_ROLES),
  name: z.string().min(1),
  nth: z.int().min(0).optional(),
})

/** One step of a recorded run. Elements are found by role and name. */
const recordedStepSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('click'), target: targetSchema }),
  z.strictObject({
    type: z.literal('fill'),
    target: targetSchema,
    value: z.string(),
  }),
  z.strictObject({
    type: z.literal('upload'),
    target: targetSchema,
    file: z.string().min(1),
  }),
  z.strictObject({
    type: z.literal('press'),
    target: targetSchema,
    key: z.enum(PRESS_KEYS),
  }),
  z.strictObject({ type: z.literal('assert'), text: z.string().min(1) }),
])

export type RecordedStep = z.infer<typeof recordedStepSchema>

/** One line for a step, such as `fill textbox "Email"`. Values stay out. */
export function describeStep(step: RecordedStep): string {
  switch (step.type) {
    case 'click':
      return `click ${describeTarget(step.target)}`
    case 'fill':
      return `fill ${describeTarget(step.target)}`
    case 'upload':
      return `upload ${step.file} with ${describeTarget(step.target)}`
    case 'press':
      return `press ${step.key} in ${describeTarget(step.target)}`
    case 'assert':
      return `see "${step.text}"`
  }
}

/**
 * A passed agent run, reduced to the steps that a script can repeat. It is
 * saved as JSON next to its Playwright test, so a replay can read it back.
 */
export const recordingSchema = z.strictObject({
  id: z.string().min(1),
  goal: z.string().min(1),
  expectedOutcomes: z.array(z.string().min(1)).min(1),
  /** The page where the run started, as a path such as "/". */
  startPath: z.string().startsWith('/'),
  /** The agent run that the steps come from. */
  source: z.strictObject({
    run: z.string(),
    model: z.string(),
    /** Set when a self-heal run repaired an older recording. */
    healedAtStep: z.int().min(1).optional(),
  }),
  steps: z.array(recordedStepSchema),
})

export type Recording = z.infer<typeof recordingSchema>

const savedActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('click'), ref: z.string() }),
  z.object({ type: z.literal('fill'), ref: z.string(), value: z.string() }),
  z.object({ type: z.literal('upload'), ref: z.string(), file: z.string() }),
  z.object({
    type: z.literal('press'),
    ref: z.string(),
    key: z.enum(PRESS_KEYS),
  }),
  z.object({ type: z.literal('assert'), text: z.string() }),
  z.object({
    type: z.literal('finish'),
    verdict: z.enum(['PASS', 'FAIL']),
    reason: z.string(),
  }),
])

/** The parts of a saved `report.json` that a recording needs. */
export const savedReportSchema = z.object({
  id: z.string().min(1),
  model: z.string(),
  verdict: z.string(),
  targetUrl: z.url(),
  intent: z.object({
    goal: z.string(),
    expectedOutcomes: z.array(z.string()).min(1),
  }),
  steps: z.array(
    z.object({
      snapshot: z.string(),
      action: savedActionSchema,
      result: z.object({ ok: z.boolean() }),
    }),
  ),
})

export type SavedReport = z.infer<typeof savedReportSchema>

export type RecordResult =
  { ok: true; recording: Recording } | { ok: false; error: string }

/** A step as a run saves it: what the agent saw, did, and whether it worked. */
export type SavedStep = SavedReport['steps'][number]

export type StepsResult =
  { ok: true; steps: RecordedStep[] } | { ok: false; error: string }

function recordStep({
  snapshot,
  action,
}: SavedStep): RecordedStep | string | null {
  switch (action.type) {
    case 'assert':
      return { type: 'assert', text: action.text }
    case 'finish':
      return null
    case 'click':
    case 'fill':
    case 'upload':
    case 'press': {
      const found = targetOf(snapshot, action.ref)
      if (!found.ok) {
        return found.error
      }
      const { target } = found
      switch (action.type) {
        case 'fill':
          return { type: 'fill', target, value: action.value }
        case 'upload':
          return { type: 'upload', target, file: action.file }
        case 'press':
          return { type: 'press', target, key: action.key }
        case 'click':
          return { type: 'click', target }
      }
    }
  }
}

/**
 * Turns the steps of an agent run into recorded steps. Steps that failed, such
 * as an assert made before the page was ready, are left out: they changed
 * nothing on the page.
 */
export function recordSteps(saved: readonly SavedStep[]): StepsResult {
  const steps: RecordedStep[] = []
  for (const [index, step] of saved.entries()) {
    if (!step.result.ok) {
      continue
    }
    const recorded = recordStep(step)
    if (typeof recorded === 'string') {
      return { ok: false, error: `Step ${String(index + 1)}: ${recorded}` }
    }
    if (recorded !== null) {
      steps.push(recorded)
    }
  }
  return { ok: true, steps }
}

/**
 * Turns a passed agent run into a recording. The verdict rules run again on
 * the saved steps, so a run that passed under older, looser rules is refused.
 */
export function recordRun(report: SavedReport, run: string): RecordResult {
  if (report.verdict !== 'PASS') {
    return {
      ok: false,
      error: `Only a passed run can be recorded. This run ended with ${report.verdict}.`,
    }
  }

  const actions = report.steps.map((step) => step.action)
  const finish = actions.find((action) => action.type === 'finish') ?? null
  const { verdict, reason } = decideVerdict({
    finish,
    expectedOutcomes: report.intent.expectedOutcomes,
    asserts: report.steps.flatMap(({ action, result }) =>
      action.type === 'assert' ? [{ text: action.text, ok: result.ok }] : [],
    ),
    blockedReason: null,
  })
  if (verdict !== 'PASS') {
    return {
      ok: false,
      error: `The run does not pass under the current verdict rules: ${reason}`,
    }
  }

  const recorded = recordSteps(report.steps)
  if (!recorded.ok) {
    return recorded
  }

  const start = new URL(report.targetUrl)
  return {
    ok: true,
    recording: {
      id: report.id,
      goal: report.intent.goal,
      expectedOutcomes: report.intent.expectedOutcomes,
      startPath: start.pathname + start.search,
      source: { run, model: report.model },
      steps: recorded.steps,
    },
  }
}
