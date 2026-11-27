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

/** One page state that the agent would observe, for example before step 3. */
export interface MeasuredState {
  /** For example `before step 3: click button "Sign in"`, or `after the last step`. */
  label: string
  url: string
  sizes: PageSizes
}

export interface ScenarioSizes {
  id: string
  goal: string
  states: MeasuredState[]
}

const VIEW_HEADINGS: Record<View, string> = {
  html: 'Full HTML',
  cleanedHtml: 'Cleaned HTML',
  tree: 'Accessibility tree',
  text: 'Visible text',
}

function row(cells: readonly (string | number)[]): string {
  return `| ${cells.map(String).join(' | ')} |`
}

function summaryRow(name: string, summary: SizeSummary): string {
  return row([
    name,
    summary.states,
    ...VIEWS.map((view) => summary.meanTokens[view]),
    `${String(ratioToTree(summary, 'html'))}×`,
    `${String(ratioToTree(summary, 'cleanedHtml'))}×`,
  ])
}

/** The Markdown report: one row per scenario and one for all of them. */
export function sizeReport(
  scenarios: readonly ScenarioSizes[],
  targetUrl: string,
): string {
  const all = summarize(
    scenarios.flatMap((scenario) =>
      scenario.states.map((state) => state.sizes),
    ),
  )
  const header = row([
    'Scenario',
    'States',
    ...VIEWS.map((view) => VIEW_HEADINGS[view]),
    'HTML ÷ tree',
    'Cleaned ÷ tree',
  ])
  const divider = row(['---', ...Array<string>(VIEWS.length + 3).fill('--:')])
  const lines = [
    '# Observation Size',
    '',
    `Written by \`pnpm agent:measure\` on ${targetUrl}. Each recorded test was replayed with no model. Before each step, and after the last one, the page was measured in four views. Tokens are counted with the gpt-oss-20b tokenizer (o200k_harmony).`,
    '',
    '- **Full HTML**: the document as `page.content()` returns it.',
    '- **Cleaned HTML**: the body without scripts, styles and comments.',
    '- **Accessibility tree**: what the IntentQA agent is sent, with refs.',
    '- **Visible text**: text only. It is the smallest, but has no roles or refs, so an agent cannot act on it.',
    '',
    'Mean tokens per page state:',
    '',
    header,
    divider,
    ...scenarios.map((scenario) =>
      summaryRow(
        scenario.id,
        summarize(scenario.states.map((state) => state.sizes)),
      ),
    ),
    summaryRow('**All**', all),
    '',
    `Over all ${String(all.states)} states the agent would be sent ${String(all.totalTokens.tree)} tree tokens, against ${String(all.totalTokens.html)} for the full HTML and ${String(all.totalTokens.cleanedHtml)} for the cleaned HTML.`,
    '',
  ]
  return lines.join('\n')
}
