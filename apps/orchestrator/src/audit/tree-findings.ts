import {
  isActionableRole,
  parseSnapshotLine,
  type SnapshotNode,
} from '../record/snapshot-target.ts'

/**
 * Problems in the accessibility tree that make a control hard to find for
 * the agent and for a screen reader user alike.
 *
 * - unnamed-control: a control without an accessible name (WCAG 4.1.2).
 *   The agent sees `button` and cannot tell what it does.
 * - ambiguous-name: two or more controls with the same role and name on one
 *   page (WCAG 2.4.4 for links). The agent and a recorded test can tell them
 *   apart only by position, and position breaks when the layout changes.
 * - clickable-without-role: an element that looks clickable but is not a
 *   control, such as a `div` with a click handler (WCAG 4.1.2). The tree
 *   calls it `generic`, so it hides what it does.
 */
export type TreeRule =
  'unnamed-control' | 'ambiguous-name' | 'clickable-without-role'

export interface TreeFinding {
  rule: TreeRule
  /** The element, for example `link "Upload data"` or `button`. */
  element: string
  /** How many elements on the page share the problem. */
  count: number
}

interface TreeNode extends SnapshotNode {
  depth: number
  /** True when a parent element is a control, such as a link. */
  insideControl: boolean
}

function describe(node: SnapshotNode): string {
  return node.name ? `${node.role} ${JSON.stringify(node.name)}` : node.role
}

/** Reads every element of a snapshot with its depth in the tree. */
function readTree(snapshot: string): TreeNode[] {
  const nodes: TreeNode[] = []
  const parents: TreeNode[] = []
  for (const line of snapshot.split('\n')) {
    const node = parseSnapshotLine(line)
    if (node === null) {
      continue
    }
    const depth = /^\s*/.exec(line)?.[0].length ?? 0
    while ((parents.at(-1)?.depth ?? -1) >= depth) {
      parents.pop()
    }
    const parent = parents.at(-1)
    const treeNode: TreeNode = {
      ...node,
      depth,
      insideControl:
        parent !== undefined &&
        (parent.insideControl || isActionableRole(parent.role)),
    }
    nodes.push(treeNode)
    parents.push(treeNode)
  }
  return nodes
}

/**
 * Finds the problems of one page state, the snapshot the agent sees. Only
 * elements with a ref count: an element without one, such as the page behind
 * a modal dialog, is hidden from the agent and from screen readers.
 */
export function findTreeIssues(snapshot: string): TreeFinding[] {
  const nodes = readTree(snapshot).filter((node) => node.ref !== null)
  const findings: TreeFinding[] = []
  const controls = nodes.filter((node) => isActionableRole(node.role))

  const unnamed = new Map<string, number>()
  for (const node of controls) {
    if (node.name === null || node.name.trim() === '') {
      unnamed.set(node.role, (unnamed.get(node.role) ?? 0) + 1)
    }
  }
  for (const [element, count] of unnamed) {
    findings.push({ rule: 'unnamed-control', element, count })
  }

  const sameName = new Map<string, number>()
  for (const node of controls) {
    if (node.name !== null && node.name.trim() !== '') {
      const key = describe(node)
      sameName.set(key, (sameName.get(key) ?? 0) + 1)
    }
  }
  for (const [element, count] of sameName) {
    if (count > 1) {
      findings.push({ rule: 'ambiguous-name', element, count })
    }
  }

  for (const node of nodes) {
    if (
      !isActionableRole(node.role) &&
      !node.insideControl &&
      node.attributes.includes('cursor=pointer')
    ) {
      findings.push({
        rule: 'clickable-without-role',
        element: describe(node),
        count: 1,
      })
    }
  }

  return findings
}
