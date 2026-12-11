import { z } from 'zod'

export const ACTION_TYPES = [
  'click',
  'fill',
  'upload',
  'press',
  'assert',
  'finish',
] as const

export const VERDICTS = ['PASS', 'FAIL'] as const

/**
 * The keys that `press` may send. Enter submits a field that has no button,
 * such as a to-do input. The list is short on purpose, like the actions.
 */
export const PRESS_KEYS = ['Enter', 'Escape', 'Tab'] as const

export type PressKey = (typeof PRESS_KEYS)[number]

function isPressKey(key: string): key is PressKey {
  return (PRESS_KEYS as readonly string[]).includes(key)
}

/**
 * The reply the model must return at each step. Groq's strict structured
 * output requires one closed object whose fields are all required, so the
 * reply is flat: a field that an action does not use is null.
 *
 * Length rules (such as non-empty strings) are not in this schema, because
 * Groq does not list `minLength` as supported. `parseDecision` checks them.
 */
export const modelReplySchema = z.strictObject({
  thought: z.string(),
  action: z.enum(ACTION_TYPES),
  ref: z.string().nullable(),
  value: z.string().nullable(),
  file: z.string().nullable(),
  text: z.string().nullable(),
  verdict: z.enum(VERDICTS).nullable(),
  reason: z.string().nullable(),
})

export type ModelReply = z.infer<typeof modelReplySchema>

/** The JSON Schema sent to the model API, without the `$schema` meta key. */
export function modelReplyJsonSchema(): Record<string, unknown> {
  const schema: Record<string, unknown> = {
    ...z.toJSONSchema(modelReplySchema),
  }
  delete schema.$schema
  return schema
}

export type Action =
  | { type: 'click'; ref: string }
  | { type: 'fill'; ref: string; value: string }
  | { type: 'upload'; ref: string; file: string }
  | { type: 'press'; ref: string; key: PressKey }
  | { type: 'assert'; text: string }
  | { type: 'finish'; verdict: (typeof VERDICTS)[number]; reason: string }

export interface Decision {
  thought: string
  action: Action
}

export type ParseResult =
  { ok: true; decision: Decision } | { ok: false; error: string }

function present(value: string | null): value is string {
  return value !== null && value.trim() !== ''
}

/** Snapshot refs look like "e13", or "f1e3" for an element in an iframe. */
const REF_PATTERN = /^(?:f\d+)?e\d+$/

/** Explains what is wrong with a ref, or returns null when it is valid. */
function refProblem(action: string, ref: string | null): string | null {
  if (!present(ref)) {
    return `${action} needs a ref`
  }
  return REF_PATTERN.test(ref)
    ? null
    : `${action} needs a ref from the snapshot, such as "e13", not "${ref}"`
}

function toAction(reply: ModelReply): Action | string {
  const ref = reply.ref ?? ''
  switch (reply.action) {
    case 'click':
      return refProblem('click', reply.ref) ?? { type: 'click', ref }
    case 'fill':
      // An empty value is allowed: it clears the field.
      return (
        refProblem('fill', reply.ref) ??
        (reply.value === null
          ? 'fill needs a value'
          : { type: 'fill', ref, value: reply.value })
      )
    case 'upload':
      return (
        refProblem('upload', reply.ref) ??
        (present(reply.file)
          ? { type: 'upload', ref, file: reply.file }
          : 'upload needs a file')
      )
    case 'press': {
      const key = reply.value ?? ''
      return (
        refProblem('press', reply.ref) ??
        (isPressKey(key)
          ? { type: 'press', ref, key }
          : `press needs a value of ${PRESS_KEYS.join(', ')}`)
      )
    }
    case 'assert':
      return present(reply.text)
        ? { type: 'assert', text: reply.text }
        : 'assert needs a text'
    case 'finish':
      if (reply.verdict === null) {
        return 'finish needs a verdict'
      }
      return present(reply.reason)
        ? { type: 'finish', verdict: reply.verdict, reason: reply.reason }
        : 'finish needs a reason'
  }
}

/**
 * Turns the model's raw JSON reply into a typed decision, or explains what is
 * wrong with it so that the agent can ask the model again.
 */
export function parseDecision(raw: unknown): ParseResult {
  const parsed = modelReplySchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, error: z.prettifyError(parsed.error) }
  }
  if (!present(parsed.data.thought)) {
    return { ok: false, error: 'thought must not be empty' }
  }
  const action = toAction(parsed.data)
  return typeof action === 'string'
    ? { ok: false, error: action }
    : { ok: true, decision: { thought: parsed.data.thought, action } }
}
