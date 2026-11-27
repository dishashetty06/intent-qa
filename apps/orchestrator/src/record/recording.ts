import { z } from 'zod'
import { decideVerdict } from '../agent/verdict.ts'
import { targetOf, type ElementTarget } from './snapshot-target.ts'

/** One step of a recorded run. Elements are found by role and name. */
export type RecordedStep =
  | { type: 'click'; target: ElementTarget }
  | { type: 'fill'; target: ElementTarget; value: string }
  | { type: 'upload'; target: ElementTarget; file: string }
  | { type: 'assert'; text: string }

/** A passed agent run, reduced to the steps that a script can repeat. */
export interface Recording {
  id: string
  goal: string
  /** The page where the run started, as a path such as "/". */
  startPath: string
  /** The agent run that the steps come from. */
  source: { run: string; model: string }
  steps: RecordedStep[]
}

const savedActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('click'), ref: z.string() }),
  z.object({ type: z.literal('fill'), ref: z.string(), value: z.string() }),
  z.object({ type: z.literal('upload'), ref: z.string(), file: z.string() }),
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

type SavedStep = SavedReport['steps'][number]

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
    case 'upload': {
      const found = targetOf(snapshot, action.ref)
      if (!found.ok) {
        return found.error
      }
      const { target } = found
      if (action.type === 'fill') {
        return { type: 'fill', target, value: action.value }
      }
      return action.type === 'upload'
        ? { type: 'upload', target, file: action.file }
        : { type: 'click', target }
    }
  }
}

/**
 * Turns a passed agent run into a recording. The verdict rules run again on
 * the saved steps, so a run that passed under older, looser rules is refused.
 * Steps that failed, such as an assert made before the page was ready, are
 * left out: they changed nothing on the page.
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

  const steps: RecordedStep[] = []
  for (const [index, step] of report.steps.entries()) {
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

  const start = new URL(report.targetUrl)
  return {
    ok: true,
    recording: {
      id: report.id,
      goal: report.intent.goal,
      startPath: start.pathname + start.search,
      source: { run, model: report.model },
      steps,
    },
  }
}
