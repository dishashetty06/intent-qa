import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { parseDecision, type Action, type ParseResult } from './actions.ts'
import { evaluateChecklist, type AssertRecord } from './checklist.ts'
import { execute, type ActionResult, type ExecutorOptions } from './executor.ts'
import {
  checkGuardrails,
  DEFAULT_LIMITS,
  type GuardrailLimits,
} from './guardrails.ts'
import {
  InvalidModelReplyError,
  type ChatModel,
  type TokenUsage,
} from './llm.ts'
import {
  DEFAULT_SETTLE,
  observe,
  waitForStablePage,
  type SettleOptions,
} from './observer.ts'
import { buildMessages, type Intent, type StepRecord } from './prompt.ts'
import { redactSecrets } from './secrets.ts'
import { decideVerdict, type RunVerdict } from './verdict.ts'

export interface RunOptions {
  page: Page
  model: ChatModel
  intent: Intent
  targetUrl: string
  executor: ExecutorOptions
  limits?: Partial<Omit<GuardrailLimits, 'allowedOrigin'>>
  /** Invalid model replies allowed in one run before it is blocked. */
  maxInvalidReplies?: number
  /** How long the page must stay unchanged after an action. */
  settle?: SettleOptions
  /** When set, a screenshot of each step is saved here. */
  screenshotDir?: string
  /** Called after each step, for live logs. */
  onStep?: (step: RunStep) => void
  /**
   * Called on the settled page before each observation, for example to audit
   * its accessibility. Its time does not count in the step's duration.
   */
  beforeObserve?: (page: Page) => Promise<void>
  /**
   * Set when the agent takes over from a replay. The run starts on the page
   * as the replay left it, instead of opening the target URL again.
   */
  handover?: Handover
}

/** What a replay did before the agent took over. */
export interface Handover {
  /** One line per replayed step, with its result, for the prompt. */
  replayedSteps: string[]
  /** The replay's asserts, so the checklist starts where the replay stopped. */
  asserts: AssertRecord[]
}

/** One step of a run, as stored in the run log. */
export interface RunStep {
  index: number
  url: string
  /** The snapshot the model saw, so a run can be reviewed afterwards. */
  snapshot: string
  thought: string
  action: Action
  result: ActionResult
  usage: TokenUsage
  durationMs: number
  screenshot?: string
}

export interface RunReport extends RunVerdict {
  intent: Intent
  targetUrl: string
  steps: RunStep[]
  usage: TokenUsage
  invalidReplies: number
  durationMs: number
}

const NO_USAGE: TokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
}

function addUsage(total: TokenUsage, usage: TokenUsage): TokenUsage {
  return {
    promptTokens: total.promptTokens + usage.promptTokens,
    completionTokens: total.completionTokens + usage.completionTokens,
    totalTokens: total.totalTokens + usage.totalTokens,
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Runs one intent: observe the page, ask the model for one action, carry it
 * out, and repeat until the model finishes or a guardrail stops the run.
 * The verdict comes from the verdict rules, not from the model alone.
 */
export async function runIntent(options: RunOptions): Promise<RunReport> {
  const { page, model, intent, targetUrl } = options
  const limits: GuardrailLimits = {
    ...DEFAULT_LIMITS,
    ...options.limits,
    allowedOrigin: new URL(targetUrl).origin,
  }
  const maxInvalidReplies = options.maxInvalidReplies ?? 3
  const allowedFiles = readdirSync(options.executor.fixturesDir)
  const started = Date.now()

  const steps: RunStep[] = []
  const history: StepRecord[] = []
  const asserts: AssertRecord[] = [...(options.handover?.asserts ?? [])]
  let usage: TokenUsage = NO_USAGE
  let finish: { verdict: 'PASS' | 'FAIL'; reason: string } | null = null
  let blockedReason: string | null = null
  let invalidReplies = 0
  let invalidReply: string | undefined

  const settle = options.settle ?? DEFAULT_SETTLE
  if (options.handover === undefined) {
    try {
      await page.goto(targetUrl)
      await waitForStablePage(page, settle)
    } catch (error) {
      // For example, the target app is not running.
      blockedReason = `Cannot open ${targetUrl}: ${errorMessage(error).split('\n')[0] ?? ''}`
    }
  }

  while (finish === null && blockedReason === null) {
    blockedReason = checkGuardrails(
      {
        actions: history.map((step) => step.action),
        tokensUsed: usage.totalTokens,
        currentUrl: page.url(),
      },
      limits,
    )
    if (blockedReason !== null) {
      break
    }

    await options.beforeObserve?.(page)
    const stepStarted = Date.now()
    // Snapshots include input values, so a filled password must be hidden
    // before the snapshot reaches the model or the run log.
    const raw = await observe(page)
    const observation = {
      ...raw,
      title: redactSecrets(raw.title, options.executor.secrets),
      snapshot: redactSecrets(raw.snapshot, options.executor.secrets),
    }

    let parsed: ParseResult
    let stepUsage: TokenUsage = NO_USAGE
    try {
      const response = await model.complete(
        buildMessages({
          intent,
          outcomes: evaluateChecklist(intent.expectedOutcomes, asserts),
          allowedFiles,
          history,
          replayedSteps: options.handover?.replayedSteps ?? [],
          observation,
          invalidReply,
        }),
      )
      stepUsage = response.usage
      usage = addUsage(usage, stepUsage)
      parsed = parseDecision(parseJson(response.content))
    } catch (error) {
      if (!(error instanceof InvalidModelReplyError)) {
        blockedReason = `The model API failed: ${errorMessage(error)}`
        break
      }
      parsed = { ok: false, error: error.message }
    }

    if (!parsed.ok) {
      invalidReplies += 1
      invalidReply = parsed.error
      if (invalidReplies >= maxInvalidReplies) {
        blockedReason = `The model gave ${String(invalidReplies)} invalid replies. Last: ${parsed.error}`
        break
      }
      continue
    }
    invalidReply = undefined

    const { thought, action } = parsed.decision
    const result = await execute(page, action, options.executor)
    if (action.type !== 'finish') {
      // Let loading states finish, so the next snapshot shows the result.
      await waitForStablePage(page, settle)
    }

    let screenshot: string | undefined
    if (options.screenshotDir !== undefined) {
      screenshot = join(
        options.screenshotDir,
        `step-${String(steps.length + 1).padStart(2, '0')}.png`,
      )
      await page.screenshot({ path: screenshot })
    }

    const step: RunStep = {
      index: steps.length + 1,
      url: observation.url,
      snapshot: observation.snapshot,
      thought,
      action,
      result,
      usage: stepUsage,
      durationMs: Date.now() - stepStarted,
      ...(screenshot === undefined ? {} : { screenshot }),
    }
    steps.push(step)
    history.push({ thought, action, result })
    options.onStep?.(step)

    if (action.type === 'assert') {
      asserts.push({ text: action.text, ok: result.ok })
    }
    if (action.type === 'finish') {
      finish = { verdict: action.verdict, reason: action.reason }
    }
  }

  return {
    ...decideVerdict({
      finish,
      expectedOutcomes: intent.expectedOutcomes,
      asserts,
      blockedReason,
    }),
    intent,
    targetUrl,
    steps,
    usage,
    invalidReplies,
    durationMs: Date.now() - started,
  }
}
