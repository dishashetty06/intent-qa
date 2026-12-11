import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { Browser, Page } from 'playwright'
import { evaluateChecklist, type OutcomeState } from '../agent/checklist.ts'
import type { GuardrailLimits } from '../agent/guardrails.ts'
import { loadIntentFile, type IntentFile } from '../agent/intent-file.ts'
import type { NamedModel } from '../agent/model-from-env.ts'
import { runIntent, type RunStep } from '../agent/loop.ts'
import type { SettleOptions } from '../agent/observer.ts'
import type { Secrets } from '../agent/secrets.ts'
import type { Verdict } from '../agent/verdict.ts'
import {
  summarizeIssues,
  type AuditedState,
  type IssueSummary,
} from '../audit/audit-report.ts'
import { auditPage } from '../audit/page-audit.ts'
import { replayWithHeal } from '../record/heal.ts'
import type { ReplayStep } from '../record/replay.ts'
import { loadRecording, saveRecording } from '../record/save.ts'
import { describeAgentStep } from './describe-step.ts'
import { listSavedRuns, loadSavedRun, type RunSummary } from './saved-run.ts'

/** What the dashboard asks for. */
export type RunRequest =
  | { kind: 'intent'; targetUrl: string; intent: IntentFile }
  | { kind: 'recording'; targetUrl: string; recordingId: string }

export interface RunInfo {
  id: string
  kind: RunRequest['kind']
  /** The scenario id, for example S1. */
  scenario: string
  goal: string
  expectedOutcomes: string[]
  targetUrl: string
  model: string
}

/** One step, from the replay or from the agent. */
export interface StepEvent {
  source: 'replay' | 'agent'
  index: number
  /** For example `fill textbox "Email"`. */
  description: string
  ok: boolean
  message: string
  /** The agent's reason for the step. Replayed steps have none. */
  thought?: string
  tokens?: number
  durationMs: number
  /** The screenshot's file name in the run folder, for example step-01.png. */
  screenshot?: string
}

export type RunEvent =
  | { type: 'started'; run: RunInfo }
  | { type: 'step'; step: StepEvent }
  | {
      /** The accessibility issues so far, sent after each audited page. */
      type: 'accessibility'
      issues: IssueSummary[]
      /** How many page states were audited. */
      states: number
    }
  | {
      type: 'finished'
      verdict: Verdict
      reason: string
      outcomes: OutcomeState[]
      tokens: number
      durationMs: number
      /** The file name of the healed test, when self-heal saved one. */
      healed: string | null
    }
  | { type: 'error'; message: string }

export type RunListener = (event: RunEvent) => void

interface RunRecord {
  info: RunInfo
  dir: string
  events: RunEvent[]
  listeners: Set<RunListener>
  done: boolean
}

/** A folder of tests, and the app they are written for. */
export interface TestFolder {
  dir: string
  /** The app's URL, which the dashboard fills in when a test is picked. */
  targetUrl?: string
}

export interface RunServiceOptions {
  /** Each run saves its evidence in a folder here. */
  runsDir: string
  /**
   * Folders of intent files that the dashboard offers, such as
   * experiments/intents. When two folders have the same id, the first wins.
   */
  intentsDirs: readonly TestFolder[]
  /** Folders of recorded tests that the dashboard can replay. */
  recordingsDirs: readonly TestFolder[]
  fixturesDir: string
  secrets: Secrets
  /** The agent's model, or null when no API key is set. */
  model: NamedModel | null
  launchBrowser: () => Promise<Browser>
  actionTimeoutMs?: number
  settle?: SettleOptions
  limits?: Partial<Omit<GuardrailLimits, 'allowedOrigin'>>
  /**
   * Audits the accessibility of each page state the run sees, with axe-core
   * and the tree rules. It costs no tokens, but takes about a second a page.
   */
  audit?: boolean
  now?: () => Date
}

/** Audits the pages of one run and keeps the issues. */
interface RunAudit {
  visit: (page: Page, label: string) => Promise<void>
  /** Saves accessibility.json in the run folder. */
  save: () => void
}

export type StartResult =
  | { ok: true; id: string }
  | { ok: false; status: 400 | 404 | 409; error: string }

export interface Choice {
  id: string
  goal: string
  expectedOutcomes: string[]
  /** The app that the test is written for, when its folder names one. */
  targetUrl?: string
}

function timestamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

function jsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .sort()
  } catch {
    return []
  }
}

/**
 * Reads every JSON file in the folders, skipping ids already read. Each item
 * comes with its folder's target URL.
 */
function readChoices<T extends { id: string }>(
  folders: readonly TestFolder[],
  read: (path: string) => T,
): { item: T; targetUrl?: string }[] {
  const seen = new Set<string>()
  return folders.flatMap(({ dir, targetUrl }) =>
    jsonFiles(dir).flatMap((name) => {
      try {
        const item = read(join(dir, name))
        if (seen.has(item.id)) {
          return []
        }
        seen.add(item.id)
        return [targetUrl === undefined ? { item } : { item, targetUrl }]
      } catch {
        return []
      }
    }),
  )
}

function withTarget<T extends object>(
  choice: T,
  targetUrl: string | undefined,
): T & { targetUrl?: string } {
  return targetUrl === undefined ? choice : { ...choice, targetUrl }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function fileName(path: string | undefined): { screenshot?: string } {
  return path === undefined ? {} : { screenshot: basename(path) }
}

function agentStep(step: RunStep): StepEvent {
  return {
    source: 'agent',
    index: step.index,
    description: describeAgentStep(step.action, step.snapshot),
    ok: step.result.ok,
    message: step.result.message,
    thought: step.thought,
    tokens: step.usage.totalTokens,
    durationMs: step.durationMs,
    ...fileName(step.screenshot),
  }
}

function replayStep(step: ReplayStep): StepEvent {
  return {
    source: 'replay',
    index: step.index,
    description: step.description,
    ok: step.result.ok,
    message: step.result.message,
    durationMs: step.durationMs,
    ...fileName(step.screenshot),
  }
}

/**
 * Starts test runs for the dashboard, one at a time, and keeps every event of
 * each run, so that a viewer who connects late still sees the whole run.
 */
export class RunService {
  private readonly runs = new Map<string, RunRecord>()
  private active: string | null = null
  private readonly options: RunServiceOptions

  constructor(options: RunServiceOptions) {
    this.options = options
  }

  get modelName(): string | null {
    return this.options.model?.name ?? null
  }

  /** The id of the run in progress, or null. */
  get activeRun(): string | null {
    return this.active
  }

  intents(): Choice[] {
    return readChoices(this.options.intentsDirs, loadIntentFile).map(
      ({ item, targetUrl }) => withTarget(item, targetUrl),
    )
  }

  recordings(): (Choice & { steps: number })[] {
    return readChoices(this.options.recordingsDirs, loadRecording).map(
      ({ item: recording, targetUrl }) =>
        withTarget(
          {
            id: recording.id,
            goal: recording.goal,
            expectedOutcomes: recording.expectedOutcomes,
            steps: recording.steps.length,
          },
          targetUrl,
        ),
    )
  }

  start(request: RunRequest): StartResult {
    if (this.active !== null) {
      return {
        ok: false,
        status: 409,
        error: `Run ${this.active} is still going. Wait for it to finish.`,
      }
    }
    if (!URL.canParse(request.targetUrl)) {
      return { ok: false, status: 400, error: 'The target URL is not valid.' }
    }

    let info: Omit<RunInfo, 'id'>
    let execute: (record: RunRecord, browser: Browser) => Promise<void>
    if (request.kind === 'intent') {
      const named = this.options.model
      if (named === null) {
        return {
          ok: false,
          status: 400,
          error:
            'The agent needs a model. Set LLM_API_KEY in .env and restart the orchestrator, or replay a recorded test, which needs no model.',
        }
      }
      info = {
        kind: 'intent',
        scenario: request.intent.id,
        goal: request.intent.goal,
        expectedOutcomes: request.intent.expectedOutcomes,
        targetUrl: request.targetUrl,
        model: named.name,
      }
      execute = (record, browser) =>
        this.runAgent(record, browser, request.intent, named)
    } else {
      if (!/^[\w-]+$/.test(request.recordingId)) {
        return { ok: false, status: 400, error: 'Unknown recording.' }
      }
      const recording = readChoices(
        this.options.recordingsDirs,
        loadRecording,
      ).find(({ item }) => item.id === request.recordingId)?.item
      if (recording === undefined) {
        return {
          ok: false,
          status: 404,
          error: `No recording ${request.recordingId}.`,
        }
      }
      info = {
        kind: 'recording',
        scenario: recording.id,
        goal: recording.goal,
        expectedOutcomes: recording.expectedOutcomes,
        targetUrl: request.targetUrl,
        model: this.options.model?.name ?? 'none',
      }
      execute = (record, browser) =>
        this.runRecording(record, browser, recording)
    }

    const now = this.options.now?.() ?? new Date()
    const suffix = request.kind === 'intent' ? '' : 'heal-'
    const id = `${timestamp(now)}-${suffix}${info.scenario}`
    const record: RunRecord = {
      info: { id, ...info },
      dir: join(this.options.runsDir, id),
      events: [],
      listeners: new Set(),
      done: false,
    }
    this.runs.set(id, record)
    this.active = id
    void this.run(record, execute)
    return { ok: true, id }
  }

  /** Finished runs saved in the runs folder, newest first. */
  history(): RunSummary[] {
    return listSavedRuns(this.options.runsDir, (scenario) =>
      this.goalOf(scenario),
    )
  }

  info(id: string): RunInfo | null {
    return this.record(id)?.info ?? null
  }

  /** The folder that holds a run's evidence, such as its screenshots. */
  folder(id: string): string | null {
    return this.record(id)?.dir ?? null
  }

  /**
   * Sends every event so far, then each new one. Returns null for an unknown
   * run, or a function that stops listening.
   */
  subscribe(id: string, listener: RunListener): (() => void) | null {
    const record = this.record(id)
    if (record === undefined) {
      return null
    }
    for (const event of record.events) {
      listener(event)
    }
    if (record.done) {
      return () => undefined
    }
    record.listeners.add(listener)
    return () => record.listeners.delete(listener)
  }

  /** Resolves when the run has finished, for tests and shutdown. */
  async waitFor(id: string): Promise<RunEvent | undefined> {
    const record = this.runs.get(id)
    if (record === undefined || record.done) {
      return record?.events.at(-1)
    }
    return new Promise((resolve) => {
      const listener: RunListener = (event) => {
        if (event.type === 'finished' || event.type === 'error') {
          record.listeners.delete(listener)
          resolve(event)
        }
      }
      record.listeners.add(listener)
    })
  }

  /** A run of this session, or a finished run read from its folder. */
  private record(id: string): RunRecord | undefined {
    const live = this.runs.get(id)
    if (live !== undefined) {
      return live
    }
    const saved = loadSavedRun(this.options.runsDir, id, (scenario) =>
      this.goalOf(scenario),
    )
    if (saved === null) {
      return undefined
    }
    const record: RunRecord = {
      info: saved.info,
      dir: join(this.options.runsDir, id),
      events: saved.events,
      listeners: new Set(),
      done: true,
    }
    this.runs.set(id, record)
    return record
  }

  /** The goal of a scenario, for old replay reports that did not save it. */
  private goalOf(scenario: string): {
    goal: string
    expectedOutcomes: string[]
  } {
    const known =
      this.recordings().find((choice) => choice.id === scenario) ??
      this.intents().find((choice) => choice.id === scenario)
    return {
      goal: known?.goal ?? `Recorded test ${scenario}`,
      expectedOutcomes: known?.expectedOutcomes ?? [],
    }
  }

  private emit(record: RunRecord, event: RunEvent): void {
    record.events.push(event)
    if (event.type === 'finished' || event.type === 'error') {
      record.done = true
      // A new run may start as soon as viewers hear that this one ended.
      if (this.active === record.info.id) {
        this.active = null
      }
    }
    for (const listener of [...record.listeners]) {
      listener(event)
    }
    if (record.done) {
      record.listeners.clear()
    }
  }

  private async run(
    record: RunRecord,
    execute: (record: RunRecord, browser: Browser) => Promise<void>,
  ): Promise<void> {
    this.emit(record, { type: 'started', run: record.info })
    let browser: Browser | undefined
    try {
      mkdirSync(record.dir, { recursive: true })
      browser = await this.options.launchBrowser()
      await execute(record, browser)
    } catch (error) {
      this.emit(record, { type: 'error', message: errorMessage(error) })
    } finally {
      await browser?.close().catch(() => undefined)
    }
  }

  /** Null when auditing is off. */
  private audit(record: RunRecord): RunAudit | null {
    if (this.options.audit !== true) {
      return null
    }
    const states: AuditedState[] = []
    return {
      visit: async (page, label) => {
        let issues
        try {
          issues = await auditPage(page)
        } catch {
          // An audit must never fail the test run, for example when the page
          // navigates while axe-core reads it. The state is left out.
          return
        }
        states.push({ label, url: page.url(), issues })
        this.emit(record, {
          type: 'accessibility',
          issues: summarizeIssues(states),
          states: states.length,
        })
      },
      save: () => {
        writeFileSync(
          join(record.dir, 'accessibility.json'),
          JSON.stringify({ issues: summarizeIssues(states), states }, null, 2),
        )
      },
    }
  }

  private executor() {
    return {
      fixturesDir: this.options.fixturesDir,
      secrets: this.options.secrets,
      actionTimeoutMs: this.options.actionTimeoutMs ?? 5_000,
    }
  }

  private async runAgent(
    record: RunRecord,
    browser: Browser,
    intent: IntentFile,
    named: NamedModel,
  ): Promise<void> {
    // A context, so that axe-core may open its helper page.
    const page = await (await browser.newContext()).newPage()
    const audit = this.audit(record)
    let observed = 0
    const report = await runIntent({
      page,
      model: named.model,
      intent,
      targetUrl: record.info.targetUrl,
      executor: this.executor(),
      screenshotDir: record.dir,
      onStep: (step) => {
        this.emit(record, { type: 'step', step: agentStep(step) })
      },
      ...(audit === null
        ? {}
        : {
            beforeObserve: (observedPage: Page) => {
              observed += 1
              return audit.visit(
                observedPage,
                `before agent step ${String(observed)}`,
              )
            },
          }),
      ...(this.options.settle === undefined
        ? {}
        : { settle: this.options.settle }),
      ...(this.options.limits === undefined
        ? {}
        : { limits: this.options.limits }),
    })
    writeFileSync(
      join(record.dir, 'report.json'),
      JSON.stringify({ id: intent.id, model: named.name, ...report }, null, 2),
    )
    audit?.save()
    this.emit(record, {
      type: 'finished',
      verdict: report.verdict,
      reason: report.reason,
      outcomes: report.outcomes,
      tokens: report.usage.totalTokens,
      durationMs: report.durationMs,
      healed: null,
    })
  }

  private async runRecording(
    record: RunRecord,
    browser: Browser,
    recording: ReturnType<typeof loadRecording>,
  ): Promise<void> {
    // A context, so that axe-core may open its helper page.
    const page = await (await browser.newContext()).newPage()
    const audit = this.audit(record)
    let observed = 0
    const report = await replayWithHeal({
      page,
      recording,
      targetUrl: record.info.targetUrl,
      executor: this.executor(),
      screenshotDir: record.dir,
      onStep: (step) => {
        this.emit(record, { type: 'step', step: replayStep(step) })
      },
      model: this.options.model?.model ?? null,
      run: record.info.id,
      modelName: record.info.model,
      onAgentStep: (step) => {
        this.emit(record, { type: 'step', step: agentStep(step) })
      },
      ...(audit === null
        ? {}
        : {
            beforeStep: (index: number) =>
              audit.visit(page, `before replayed step ${String(index)}`),
            beforeAgentObserve: (observedPage: Page) => {
              observed += 1
              return audit.visit(
                observedPage,
                `before agent step ${String(observed)}`,
              )
            },
          }),
      ...(this.options.settle === undefined
        ? {}
        : { settle: this.options.settle }),
      ...(this.options.limits === undefined
        ? {}
        : { limits: this.options.limits }),
    })
    writeFileSync(
      join(record.dir, 'report.json'),
      JSON.stringify(
        {
          ...report,
          targetUrl: record.info.targetUrl,
          model: record.info.model,
          goal: recording.goal,
          expectedOutcomes: recording.expectedOutcomes,
        },
        null,
        2,
      ),
    )
    audit?.save()
    let healed: string | null = null
    if (report.healed !== null) {
      healed = basename(
        saveRecording(report.healed, record.dir, this.options.fixturesDir).spec,
      )
    }
    this.emit(record, {
      type: 'finished',
      verdict: report.verdict,
      reason: report.reason,
      outcomes:
        report.agent?.outcomes ??
        evaluateChecklist(recording.expectedOutcomes, report.replay.asserts),
      tokens: report.usage.totalTokens,
      durationMs: report.durationMs,
      healed,
    })
  }
}
