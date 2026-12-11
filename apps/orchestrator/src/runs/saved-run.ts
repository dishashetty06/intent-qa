import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { PRESS_KEYS } from '../agent/actions.ts'
import { evaluateChecklist, type OutcomeState } from '../agent/checklist.ts'
import { describeAgentStep } from './describe-step.ts'
import type { RunEvent, RunInfo, StepEvent } from './run-service.ts'

// Reads the report.json of a finished run back as dashboard events, so that
// a past run can be shown the same way as a live one. Reports from older
// versions miss some fields, so most fields here are optional.

const VERDICT = z.enum(['PASS', 'FAIL', 'BLOCKED'])

const actionSchema = z.discriminatedUnion('type', [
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

const resultSchema = z.object({ ok: z.boolean(), message: z.string() })

const outcomeSchema = z.object({
  text: z.string(),
  status: z.enum(['passed', 'next', 'pending']),
  failedAttempts: z.number().optional(),
})

const agentStepSchema = z.object({
  index: z.number(),
  snapshot: z.string(),
  thought: z.string(),
  action: actionSchema,
  result: resultSchema,
  usage: z.object({ totalTokens: z.number() }),
  durationMs: z.number(),
  screenshot: z.string().optional(),
})

const agentReportSchema = z.object({
  model: z.string().optional(),
  verdict: VERDICT,
  reason: z.string(),
  intent: z.object({
    goal: z.string(),
    expectedOutcomes: z.array(z.string()),
  }),
  targetUrl: z.string(),
  steps: z.array(agentStepSchema),
  outcomes: z.array(outcomeSchema).optional(),
  usage: z.object({ totalTokens: z.number() }),
  durationMs: z.number(),
})

const replayStepSchema = z.object({
  index: z.number(),
  description: z.string(),
  result: resultSchema,
  durationMs: z.number(),
  screenshot: z.string().optional(),
})

const healReportSchema = z.object({
  id: z.string(),
  verdict: VERDICT,
  reason: z.string(),
  mode: z.enum(['replay', 'agent']),
  replay: z.object({
    steps: z.array(replayStepSchema),
    asserts: z.array(z.object({ text: z.string(), ok: z.boolean() })),
  }),
  agent: agentReportSchema.nullable(),
  healed: z.object({ id: z.string() }).nullable(),
  usage: z.object({ totalTokens: z.number() }),
  durationMs: z.number(),
  // Written since the dashboard was added.
  targetUrl: z.string().optional(),
  model: z.string().optional(),
  goal: z.string().optional(),
  expectedOutcomes: z.array(z.string()).optional(),
})

const issueSchema = z.object({
  source: z.enum(['axe', 'tree']),
  rule: z.string(),
  impact: z.enum(['critical', 'serious', 'moderate', 'minor']),
  help: z.string(),
  element: z.string(),
  pages: z.array(z.string()),
})

/** The accessibility.json that a run with auditing on saves. */
const accessibilitySchema = z.object({
  issues: z.array(issueSchema),
  states: z.array(z.unknown()),
})

export interface SavedRun {
  info: RunInfo
  events: RunEvent[]
}

export interface RunSummary {
  id: string
  kind: RunInfo['kind']
  scenario: string
  verdict: z.infer<typeof VERDICT>
  tokens: number
  durationMs: number
  targetUrl: string
}

/** Run folders are named `<time>-<scenario>` or `<time>-heal-<scenario>`. */
const RUN_ID = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-[\w-]+$/

export function isRunId(id: string): boolean {
  return RUN_ID.test(id)
}

function screenshotName(path: string | undefined): { screenshot?: string } {
  return path === undefined ? {} : { screenshot: basename(path) }
}

function agentEvents(steps: z.infer<typeof agentStepSchema>[]): RunEvent[] {
  return steps.map((step) => ({
    type: 'step',
    step: {
      source: 'agent',
      index: step.index,
      description: describeAgentStep(step.action, step.snapshot),
      ok: step.result.ok,
      message: step.result.message,
      thought: step.thought,
      tokens: step.usage.totalTokens,
      durationMs: step.durationMs,
      ...screenshotName(step.screenshot),
    } satisfies StepEvent,
  }))
}

function agentOutcomes(
  report: z.infer<typeof agentReportSchema>,
): OutcomeState[] {
  if (report.outcomes) {
    return report.outcomes.map(({ text, status, failedAttempts }) =>
      status === 'next'
        ? { text, status, failedAttempts: failedAttempts ?? 0 }
        : { text, status },
    )
  }
  const asserts = report.steps.flatMap((step) =>
    step.action.type === 'assert'
      ? [{ text: step.action.text, ok: step.result.ok }]
      : [],
  )
  return evaluateChecklist(report.intent.expectedOutcomes, asserts)
}

/** The scenario id from a folder name: `S5` from `...-S5` or `...-heal-S5`. */
function scenarioOf(id: string): string {
  return id.slice(20).replace(/^heal-/, '')
}

/** The accessibility event of a run, or null when it was not audited. */
function savedAccessibility(runDir: string): RunEvent | null {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(runDir, 'accessibility.json'), 'utf8'))
  } catch {
    return null
  }
  const parsed = accessibilitySchema.safeParse(raw)
  return parsed.success
    ? {
        type: 'accessibility',
        issues: parsed.data.issues,
        states: parsed.data.states.length,
      }
    : null
}

/**
 * Reads one finished run. `goalOf` finds the goal of a recording, for older
 * replay reports that did not save it. Returns null when the folder has no
 * report that can be read.
 */
export function loadSavedRun(
  runsDir: string,
  id: string,
  goalOf: (scenario: string) => { goal: string; expectedOutcomes: string[] },
): SavedRun | null {
  if (!isRunId(id)) {
    return null
  }
  const run = readReport(runsDir, id, goalOf)
  const accessibility = savedAccessibility(join(runsDir, id))
  if (run !== null && accessibility !== null) {
    // As in a live run, the issues come before the end of the run.
    run.events.splice(-1, 0, accessibility)
  }
  return run
}

function readReport(
  runsDir: string,
  id: string,
  goalOf: (scenario: string) => { goal: string; expectedOutcomes: string[] },
): SavedRun | null {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(runsDir, id, 'report.json'), 'utf8'))
  } catch {
    return null
  }

  const heal = healReportSchema.safeParse(raw)
  if (heal.success) {
    const report = heal.data
    const known = report.agent?.intent ?? goalOf(report.id)
    const info: RunInfo = {
      id,
      kind: 'recording',
      scenario: report.id,
      goal: report.goal ?? known.goal,
      expectedOutcomes: report.expectedOutcomes ?? known.expectedOutcomes,
      targetUrl: report.targetUrl ?? report.agent?.targetUrl ?? '',
      model: report.model ?? (report.mode === 'agent' ? 'unknown' : 'none'),
    }
    const replaySteps: RunEvent[] = report.replay.steps.map((step) => ({
      type: 'step',
      step: {
        source: 'replay',
        index: step.index,
        description: step.description,
        ok: step.result.ok,
        message: step.result.message,
        durationMs: step.durationMs,
        ...screenshotName(step.screenshot),
      },
    }))
    const healedSpec = join(runsDir, id, `${report.id}.spec.ts`)
    return {
      info,
      events: [
        { type: 'started', run: info },
        ...replaySteps,
        ...agentEvents(report.agent?.steps ?? []),
        {
          type: 'finished',
          verdict: report.verdict,
          reason: report.reason,
          outcomes: report.agent
            ? agentOutcomes(report.agent)
            : evaluateChecklist(info.expectedOutcomes, report.replay.asserts),
          tokens: report.usage.totalTokens,
          durationMs: report.durationMs,
          healed:
            report.healed !== null && existsSync(healedSpec)
              ? basename(healedSpec)
              : null,
        },
      ],
    }
  }

  const agent = agentReportSchema.safeParse(raw)
  if (!agent.success) {
    return null
  }
  const report = agent.data
  const info: RunInfo = {
    id,
    kind: 'intent',
    scenario: scenarioOf(id),
    goal: report.intent.goal,
    expectedOutcomes: report.intent.expectedOutcomes,
    targetUrl: report.targetUrl,
    model: report.model ?? 'unknown',
  }
  return {
    info,
    events: [
      { type: 'started', run: info },
      ...agentEvents(report.steps),
      {
        type: 'finished',
        verdict: report.verdict,
        reason: report.reason,
        outcomes: agentOutcomes(report),
        tokens: report.usage.totalTokens,
        durationMs: report.durationMs,
        healed: null,
      },
    ],
  }
}

/** The finished runs in `runsDir`, newest first. */
export function listSavedRuns(
  runsDir: string,
  goalOf: (scenario: string) => { goal: string; expectedOutcomes: string[] },
  limit = 50,
): RunSummary[] {
  let names: string[]
  try {
    names = readdirSync(runsDir).filter(isRunId).sort().reverse()
  } catch {
    return []
  }
  const summaries: RunSummary[] = []
  for (const id of names) {
    if (summaries.length >= limit) break
    const run = loadSavedRun(runsDir, id, goalOf)
    const end = run?.events.at(-1)
    if (run === null || end?.type !== 'finished') continue
    summaries.push({
      id,
      kind: run.info.kind,
      scenario: run.info.scenario,
      verdict: end.verdict,
      tokens: end.tokens,
      durationMs: end.durationMs,
      targetUrl: run.info.targetUrl,
    })
  }
  return summaries
}
