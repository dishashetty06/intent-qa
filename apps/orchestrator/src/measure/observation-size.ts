import { countTokens } from 'gpt-tokenizer/model/gpt-oss-20b'
import type { Page } from 'playwright'

/**
 * The ways an agent can be shown one page:
 * - html: the whole document, as `page.content()` returns it.
 * - cleanedHtml: the body only, without scripts, styles and comments. This is
 *   what a DOM-based agent usually sends after it trims the page.
 * - tree: the accessibility tree that IntentQA sends, with refs.
 * - text: the visible text only. It is the smallest view, but it has no roles
 *   and no refs, so the agent cannot tell what it can click.
 */
export const VIEWS = ['html', 'cleanedHtml', 'tree', 'text'] as const
export type View = (typeof VIEWS)[number]

export interface Size {
  chars: number
  /** Tokens for gpt-oss-20b, the model that the agent uses. */
  tokens: number
}

export type PageSizes = Record<View, Size>

export function sizeOf(text: string): Size {
  return { chars: text.length, tokens: countTokens(text) }
}

/** The body of an HTML document, without scripts, styles and comments. */
export function cleanHtml(html: string): string {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html
  return body
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim()
}

/** Reads every view of the current page and measures it. */
export async function measurePage(page: Page): Promise<PageSizes> {
  const html = await page.content()
  return {
    html: sizeOf(html),
    cleanedHtml: sizeOf(cleanHtml(html)),
    tree: sizeOf(await page.ariaSnapshot({ mode: 'ai' })),
    text: sizeOf(await page.locator('body').innerText()),
  }
}

export interface SizeSummary {
  states: number
  /** Mean tokens of each view over all states. */
  meanTokens: Record<View, number>
  /** Sum of tokens of each view over all states. */
  totalTokens: Record<View, number>
}

function byView(value: (view: View) => number): Record<View, number> {
  return Object.fromEntries(VIEWS.map((view) => [view, value(view)])) as Record<
    View,
    number
  >
}

export function summarize(states: readonly PageSizes[]): SizeSummary {
  const total = byView((view) =>
    states.reduce((sum, state) => sum + state[view].tokens, 0),
  )
  return {
    states: states.length,
    totalTokens: total,
    meanTokens: byView((view) =>
      states.length === 0 ? 0 : Math.round(total[view] / states.length),
    ),
  }
}

/** How many times larger `view` is than the tree, to one decimal. */
export function ratioToTree(summary: SizeSummary, view: View): number {
  const tree = summary.totalTokens.tree
  return tree === 0
    ? 0
    : Math.round((summary.totalTokens[view] / tree) * 10) / 10
}
