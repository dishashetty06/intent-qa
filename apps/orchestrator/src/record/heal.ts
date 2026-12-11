import type { GuardrailLimits } from '../agent/guardrails.ts'
import type { ChatModel, TokenUsage } from '../agent/llm.ts'
import {
  runIntent,
  type RunOptions,
  type RunReport,
  type RunStep,
} from '../agent/loop.ts'
import type { Verdict } from '../agent/verdict.ts'
import { recordSteps, type Recording } from './recording.ts'
import {
  replayRecording,
  type ReplayOptions,
  type ReplayResult,
  type ReplayStep,
} from './replay.ts'

export interface HealOptions extends ReplayOptions {
  /** The model for the takeover, or null to replay only. */
  model: ChatModel | null
  /** Names the healed recording's source, for example the run folder. */
  run: string
  modelName: string
  limits?: Partial<Omit<GuardrailLimits, 'allowedOrigin'>>
  onAgentStep?: (step: RunStep) => void
  /** Passed to the agent as `beforeObserve` when it takes over. */
  beforeAgentObserve?: RunOptions['beforeObserve']
}

/**
 * - replay: the recording passed on its own, with no model calls.
 * - agent: a replayed step failed and the agent took over from it.
 */
export type HealMode = 'replay' | 'agent'

export interface HealReport {
  id: string
  verdict: Verdict
  reason: string
  mode: HealMode
  replay: ReplayResult
  agent: RunReport | null
  /** The repaired recording, when the agent passed. */
  healed: Recording | null
  usage: TokenUsage
  durationMs: number
}

const NO_USAGE: TokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
}

function replayLine(step: ReplayStep): string {
  return `${step.description} -> ${step.result.ok ? 'OK' : 'FAILED'}: ${step.result.message}`
}

/**
 * Builds the repaired recording: the replayed steps that worked, then the
 * agent's steps from the point where the replay failed.
 */
function healRecording(
  recording: Recording,
  failedAt: number,
  agent: RunReport,
  options: HealOptions,
): { healed: Recording | null; note: string } {
  const agentSteps = recordSteps(agent.steps)
  if (!agentSteps.ok) {
    return {
      healed: null,
      note: ` The repaired steps could not be recorded: ${agentSteps.error}`,
    }
  }
  return {
    healed: {
      ...recording,
      source: {
        run: options.run,
        model: options.modelName,
        healedAtStep: failedAt,
      },
      steps: [...recording.steps.slice(0, failedAt - 1), ...agentSteps.steps],
    },
    note: '',
  }
}

/**
 * Runs a recorded test the cheap way first. Only when a replayed step fails
 * does the agent take over, from the page where the replay stopped. When the
 * agent then passes, its steps replace the broken part of the recording.
 * This is the self-heal of PRD §6.3.
 */
export async function replayWithHeal(
  options: HealOptions,
): Promise<HealReport> {
  const started = Date.now()
  const { recording } = options
  const replay = await replayRecording(options)
  const report = (
    fields: Omit<HealReport, 'id' | 'replay' | 'durationMs'>,
  ): HealReport => ({
    id: recording.id,
    replay,
    ...fields,
    durationMs: Date.now() - started,
  })
  const replayOnly = {
    mode: 'replay' as const,
    agent: null,
    healed: null,
    usage: NO_USAGE,
  }

  if (replay.outcome === 'passed') {
    return report({ verdict: 'PASS', reason: replay.reason, ...replayOnly })
  }
  if (replay.outcome === 'blocked' || replay.failedAt === null) {
    return report({ verdict: 'BLOCKED', reason: replay.reason, ...replayOnly })
  }
  if (options.model === null) {
    return report({
      verdict: 'BLOCKED',
      reason: `${replay.reason} Self-heal needs a model: set LLM_API_KEY in .env.`,
      ...replayOnly,
    })
  }

  const agent = await runIntent({
    page: options.page,
    model: options.model,
    intent: {
      goal: recording.goal,
      expectedOutcomes: recording.expectedOutcomes,
    },
    targetUrl: options.targetUrl,
    executor: options.executor,
    ...(options.limits === undefined ? {} : { limits: options.limits }),
    ...(options.settle === undefined ? {} : { settle: options.settle }),
    ...(options.screenshotDir === undefined
      ? {}
      : { screenshotDir: options.screenshotDir }),
    ...(options.onAgentStep === undefined
      ? {}
      : { onStep: options.onAgentStep }),
    ...(options.beforeAgentObserve === undefined
      ? {}
      : { beforeObserve: options.beforeAgentObserve }),
    handover: {
      replayedSteps: replay.steps.map(replayLine),
      asserts: replay.asserts,
    },
  })

  const { healed, note } =
    agent.verdict === 'PASS'
      ? healRecording(recording, replay.failedAt, agent, options)
      : { healed: null, note: '' }
  return report({
    verdict: agent.verdict,
    reason: `${replay.reason} The agent took over: ${agent.reason}${note}`,
    mode: 'agent',
    agent,
    healed,
    usage: agent.usage,
  })
}
