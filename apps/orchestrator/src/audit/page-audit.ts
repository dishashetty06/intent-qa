import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from 'playwright'
import { findTreeIssues, type TreeRule } from './tree-findings.ts'

/** axe-core's scale, used for the tree rules too. */
export type Impact = 'minor' | 'moderate' | 'serious' | 'critical'

/** One accessibility problem on one page state. */
export interface Issue {
  /** `axe` for axe-core's WCAG rules, `tree` for the agent's own view. */
  source: 'axe' | 'tree'
  /** For example `label` (axe) or `unnamed-control` (tree). */
  rule: string
  impact: Impact
  help: string
  /** A CSS selector (axe) or the element in the tree, such as `button`. */
  element: string
}

/** The WCAG 2.x levels A and AA, as tagged in axe-core. */
export const WCAG_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
] as const

const TREE_RULES: Record<TreeRule, { impact: Impact; help: string }> = {
  'unnamed-control': {
    impact: 'serious',
    help: 'Controls must have an accessible name',
  },
  'clickable-without-role': {
    impact: 'serious',
    help: 'Clickable elements must have a control role, such as button',
  },
  'ambiguous-name': {
    impact: 'moderate',
    help: 'Controls with the same role should have different names',
  },
}

/** Runs axe-core's WCAG A and AA rules on the page as it is now. */
async function axeIssues(page: Page): Promise<Issue[]> {
  const results = await new AxeBuilder({ page })
    .withTags([...WCAG_TAGS])
    .analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map((node) => ({
      source: 'axe' as const,
      rule: violation.id,
      impact: node.impact ?? violation.impact ?? 'minor',
      help: violation.help,
      element: node.target.flat().join(' '),
    })),
  )
}

/** Reads the same tree the agent reads and applies the tree rules. */
async function treeIssues(page: Page): Promise<Issue[]> {
  const snapshot = await page.ariaSnapshot({ mode: 'ai' })
  return findTreeIssues(snapshot).map((finding) => ({
    source: 'tree' as const,
    rule: finding.rule,
    ...TREE_RULES[finding.rule],
    element:
      finding.count > 1
        ? `${finding.element} (${String(finding.count)} on the page)`
        : finding.element,
  }))
}

/**
 * Audits the page as it is now, with axe-core and with the tree rules. The
 * page must come from `browser.newContext()`, not `browser.newPage()`,
 * because axe-core opens a helper page in the same context.
 */
export async function auditPage(page: Page): Promise<Issue[]> {
  return [...(await axeIssues(page)), ...(await treeIssues(page))]
}
