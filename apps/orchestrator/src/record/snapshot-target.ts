import type { Locator, Page } from 'playwright'

/**
 * Roles that a recorded step may act on. Each is a role that Playwright's
 * `getByRole` accepts.
 */
export const ACTIONABLE_ROLES = [
  'button',
  'checkbox',
  'combobox',
  'link',
  'menuitem',
  'option',
  'radio',
  'searchbox',
  'slider',
  'spinbutton',
  'switch',
  'tab',
  'textbox',
] as const

export type ActionableRole = (typeof ACTIONABLE_ROLES)[number]

/**
 * How a recorded script finds an element again without the snapshot: by its
 * role and accessible name, as `getByRole` does.
 */
export interface ElementTarget {
  role: ActionableRole
  name: string
  /**
   * The position among elements with the same role and name, counted from 0.
   * Set only when the name is not unique, as Playwright's code generator does.
   */
  nth?: number
}

/** For example `link "Upload data" (number 2)`. */
export function describeTarget({ role, name, nth }: ElementTarget): string {
  const position = nth === undefined ? '' : ` (number ${String(nth + 1)})`
  return `${role} "${name}"${position}`
}

/** Finds a recorded element again, as the exported Playwright test does. */
export function locatorFor(
  page: Page,
  { role, name, nth }: ElementTarget,
): Locator {
  const locator = page.getByRole(role, { name, exact: true })
  return nth === undefined ? locator : locator.nth(nth)
}

export type TargetResult =
  { ok: true; target: ElementTarget } | { ok: false; error: string }

export interface SnapshotNode {
  role: string
  name: string | null
  ref: string | null
  /** The bracketed flags, for example `level=1` or `cursor=pointer`. */
  attributes: string[]
}

/** `role "name" [attribute] [ref=e7]`, the start of a snapshot key. */
const KEY_PATTERN = /^([a-z]+)(?: ("(?:[^"\\]|\\.)*"))?((?: \[[^\]]+\])*)/

function parseJsonString(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

/** The key of a snapshot line, such as `button "Sign in" [ref=e17]`. */
function readKey(line: string): string | null {
  const item = /^\s*- (.*)$/.exec(line)?.[1]
  if (item === undefined || !item.startsWith('"')) {
    return item ?? null
  }
  // YAML needs quotes around a key with special characters, such as ": ".
  const quoted = /^"(?:[^"\\]|\\.)*"/.exec(item)?.[0]
  return quoted === undefined ? null : parseJsonString(quoted)
}

/**
 * Reads one line of `page.ariaSnapshot({ mode: 'ai' })`. Playwright writes
 * the name with `JSON.stringify`, so `JSON.parse` reads it back.
 */
export function parseSnapshotLine(line: string): SnapshotNode | null {
  const key = readKey(line)
  const match = key === null ? null : KEY_PATTERN.exec(key)
  if (match === null) {
    return null
  }
  const [, role = '', quotedName, attributes = ''] = match
  const name = quotedName === undefined ? null : parseJsonString(quotedName)
  if (quotedName !== undefined && name === null) {
    return null
  }
  const flags = [...attributes.matchAll(/\[([^\]]+)\]/g)].map(
    ([, flag = '']) => flag,
  )
  const ref =
    flags.find((flag) => flag.startsWith('ref='))?.slice('ref='.length) ?? null
  return { role, name, ref, attributes: flags }
}

export function isActionableRole(role: string): role is ActionableRole {
  return (ACTIONABLE_ROLES as readonly string[]).includes(role)
}

/**
 * Finds the element with `ref` in a snapshot and describes it by role and
 * name, so that a script can find it again after the snapshot is gone.
 */
export function targetOf(snapshot: string, ref: string): TargetResult {
  const nodes = snapshot
    .split('\n')
    .map(parseSnapshotLine)
    .filter((node) => node !== null)
  const node = nodes.find((candidate) => candidate.ref === ref)

  if (node === undefined) {
    return { ok: false, error: `ref ${ref} is not in the snapshot` }
  }
  if (!isActionableRole(node.role)) {
    return {
      ok: false,
      error: `${ref} is a ${node.role}, which a recorded step cannot act on`,
    }
  }
  if (node.name === null || node.name === '') {
    return {
      ok: false,
      error: `${ref} (${node.role}) has no accessible name to find it by`,
    }
  }

  const target: ElementTarget = { role: node.role, name: node.name }
  const sameNodes = nodes.filter(
    (candidate) => candidate.role === node.role && candidate.name === node.name,
  )
  return {
    ok: true,
    target:
      sameNodes.length > 1
        ? { ...target, nth: sameNodes.indexOf(node) }
        : target,
  }
}
