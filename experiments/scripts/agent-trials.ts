import { join } from 'node:path'

// The agent experiment runs each scenario on each variant, one or more times.
// One run is a trial. Its result is saved as soon as it ends, so an
// experiment that stops, for example when the free tier's daily tokens run
// out, continues where it stopped.

export interface Trial {
  variant: string
  scenario: string
  /** 1 for the first run of this scenario on this variant. */
  repeat: number
}

/** The subset of the orchestrator's report.json that the experiment reads. */
export interface AgentReport {
  verdict: 'PASS' | 'FAIL' | 'BLOCKED'
  reason: string
  steps: { result: { ok: boolean } }[]
  usage: { promptTokens: number; totalTokens: number }
  invalidReplies: number
  durationMs: number
  outcomes: { text: string; status: string }[]
}

export interface TrialResult extends Trial {
  model: string
  verdict: AgentReport['verdict']
  reason: string
  steps: number
  /** Steps whose action failed, which the agent had to recover from. */
  failedSteps: number
  tokens: number
  promptTokens: number
  invalidReplies: number
  durationMs: number
  outcomesPassed: number
  outcomes: number
  /** The run folder in apps/orchestrator/runs, with the evidence. */
  run: string
}

/** `gpt-oss-120b` from `openai/gpt-oss-120b`, for folder names. */
export function modelSlug(model: string): string {
  return (model.split('/').at(-1) ?? model).replace(/[^\w.-]/g, '-')
}

export function trialPath(
  resultsDir: string,
  model: string,
  { variant, scenario, repeat }: Trial,
): string {
  return join(
    resultsDir,
    modelSlug(model),
    variant,
    `${scenario}-r${String(repeat)}.json`,
  )
}

/**
 * Every trial in a fixed order: variant, then repeat, then scenario. Each
 * round of repeats covers all scenarios first, so a stopped experiment has
 * an even spread. `done` says which trials already have a result.
 */
export function planTrials(
  variants: readonly string[],
  scenarios: readonly string[],
  repeats: number,
  done: (trial: Trial) => boolean,
): Trial[] {
  const trials: Trial[] = []
  for (const variant of variants) {
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      for (const scenario of scenarios) {
        const trial = { variant, scenario, repeat }
        if (!done(trial)) {
          trials.push(trial)
        }
      }
    }
  }
  return trials
}

/**
 * True when the run stopped because the model API failed, for example after
 * the daily token limit. Such a run says nothing about the agent, so it is
 * not saved as a result.
 */
export function isApiFailure(report: AgentReport): boolean {
  return (
    report.verdict === 'BLOCKED' &&
    report.reason.startsWith('The model API failed')
  )
}

export function toTrialResult(
  trial: Trial,
  model: string,
  run: string,
  report: AgentReport,
): TrialResult {
  return {
    ...trial,
    model,
    verdict: report.verdict,
    reason: report.reason,
    steps: report.steps.length,
    failedSteps: report.steps.filter((step) => !step.result.ok).length,
    tokens: report.usage.totalTokens,
    promptTokens: report.usage.promptTokens,
    invalidReplies: report.invalidReplies,
    durationMs: report.durationMs,
    outcomesPassed: report.outcomes.filter(
      (outcome) => outcome.status === 'passed',
    ).length,
    outcomes: report.outcomes.length,
    run,
  }
}
