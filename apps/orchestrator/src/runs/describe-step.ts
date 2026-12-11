import type { Action } from '../agent/actions.ts'
import { describeAction } from '../agent/prompt.ts'
import {
  describeTarget,
  parseSnapshotLine,
  targetOf,
} from '../record/snapshot-target.ts'

/** The element that `ref` points at, as `role "name"`, or null. */
function nameOf(snapshot: string, ref: string): string | null {
  const found = targetOf(snapshot, ref)
  if (found.ok) {
    return describeTarget(found.target)
  }
  // Not an actionable element, such as a table cell: name it anyway.
  const node = snapshot
    .split('\n')
    .map(parseSnapshotLine)
    .find((candidate) => candidate?.ref === ref)
  if (!node) {
    return null
  }
  return node.name ? `${node.role} "${node.name}"` : node.role
}

/**
 * Describes an agent step for people: `click link "View runs"` instead of
 * `click e120`. The element's role and name come from the snapshot that the
 * agent saw. When the ref is not in that snapshot, the ref stays.
 */
export function describeAgentStep(action: Action, snapshot: string): string {
  if (!('ref' in action)) {
    return describeAction(action)
  }
  const element = nameOf(snapshot, action.ref)
  if (element === null) {
    return describeAction(action)
  }
  switch (action.type) {
    case 'click':
      return `click ${element}`
    case 'fill':
      return `fill ${element} with "${action.value}"`
    case 'upload':
      return `upload ${action.file} with ${element}`
    case 'press':
      return `press ${action.key} in ${element}`
  }
}
