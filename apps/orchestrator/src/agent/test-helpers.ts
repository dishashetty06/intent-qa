import type { ModelReply } from './actions.ts'
import type { ChatModel } from './llm.ts'
import type { ChatMessage } from './prompt.ts'

/**
 * Finds the ref of an element in an accessibility snapshot, for example
 * `refOf(snapshot, 'button "Sign in"')`. Attributes may stand between the name
 * and the ref, as in `button "Sign in" [active] [ref=e8]`.
 */
export function refOf(snapshot: string, element: string): string {
  const escaped = element.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(
    `${escaped}(?: \\[(?!ref=)[^\\]]*\\])* \\[ref=(\\w+)\\]`,
  )
  const ref = pattern.exec(snapshot)?.[1]
  if (ref === undefined) {
    throw new Error(`No ref for ${element} in:\n${snapshot}`)
  }
  return ref
}

export type Step = (prompt: string) => Partial<ModelReply>

/** A fake model that follows a script and records every prompt it got. */
export function scriptedModel(
  script: Step[],
): ChatModel & { prompts: string[] } {
  const prompts: string[] = []
  return {
    prompts,
    complete(messages: readonly ChatMessage[]) {
      const prompt = messages.map((message) => message.content).join('\n')
      prompts.push(prompt)
      const step = script[Math.min(prompts.length - 1, script.length - 1)]
      const reply: ModelReply = {
        thought: 'Next step.',
        action: 'click',
        ref: null,
        value: null,
        file: null,
        text: null,
        verdict: null,
        reason: null,
        ...step?.(prompt),
      }
      return Promise.resolve({
        content: JSON.stringify(reply),
        usage: { promptTokens: 90, completionTokens: 10, totalTokens: 100 },
      })
    },
  }
}

export const fill =
  (element: string, value: string): Step =>
  (prompt) => ({
    action: 'fill',
    ref: refOf(prompt, element),
    value,
  })
export const click =
  (element: string): Step =>
  (prompt) => ({
    action: 'click',
    ref: refOf(prompt, element),
  })
export const assertText =
  (text: string): Step =>
  () => ({ action: 'assert', text })
export const finishPass: Step = () => ({
  action: 'finish',
  verdict: 'PASS',
  reason: 'Signed in.',
})
