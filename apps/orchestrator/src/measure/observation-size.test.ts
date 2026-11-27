import { chromium, type Browser } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  cleanHtml,
  measurePage,
  ratioToTree,
  sizeOf,
  sizeReport,
  summarize,
  type PageSizes,
} from './observation-size.ts'

function sizes(tokens: Record<keyof PageSizes, number>): PageSizes {
  return {
    html: { chars: 0, tokens: tokens.html },
    cleanedHtml: { chars: 0, tokens: tokens.cleanedHtml },
    tree: { chars: 0, tokens: tokens.tree },
    text: { chars: 0, tokens: tokens.text },
  }
}

describe('cleanHtml', () => {
  it('keeps the body and drops scripts, styles and comments', () => {
    const html = `<!doctype html><html><head><title>T</title><style>p{}</style></head>
<body class="b">
  <!-- note -->
  <main>
    <p>Hi</p>
  </main>
  <script type="module">run()</script>
</body></html>`

    expect(cleanHtml(html)).toBe('<main><p>Hi</p></main>')
  })

  it('cleans a fragment that has no body', () => {
    expect(cleanHtml('<p>A</p> <style>x</style>')).toBe('<p>A</p>')
  })
})

describe('sizeOf', () => {
  it('counts characters and gpt-oss tokens', () => {
    expect(sizeOf('')).toEqual({ chars: 0, tokens: 0 })
    const size = sizeOf('button "Sign in" [ref=e17]')
    expect(size.chars).toBe(26)
    expect(size.tokens).toBeGreaterThan(0)
    expect(size.tokens).toBeLessThan(size.chars)
  })
})

describe('summarize', () => {
  it('sums and averages the tokens of each view', () => {
    const summary = summarize([
      sizes({ html: 1000, cleanedHtml: 600, tree: 100, text: 50 }),
      sizes({ html: 3000, cleanedHtml: 1400, tree: 300, text: 150 }),
    ])

    expect(summary).toEqual({
      states: 2,
      totalTokens: { html: 4000, cleanedHtml: 2000, tree: 400, text: 200 },
      meanTokens: { html: 2000, cleanedHtml: 1000, tree: 200, text: 100 },
    })
    expect(ratioToTree(summary, 'html')).toBe(10)
    expect(ratioToTree(summary, 'text')).toBe(0.5)
  })

  it('handles no states', () => {
    const summary = summarize([])
    expect(summary.meanTokens.tree).toBe(0)
    expect(ratioToTree(summary, 'html')).toBe(0)
  })
})

describe('sizeReport', () => {
  it('has a row per scenario and a row for all of them', () => {
    const state = (tree: number) => ({
      label: 'before step 1',
      url: 'http://app.test/',
      sizes: sizes({ html: tree * 10, cleanedHtml: tree * 4, tree, text: 1 }),
    })
    const report = sizeReport(
      [
        { id: 'S1', goal: 'a', states: [state(100), state(300)] },
        { id: 'S2', goal: 'b', states: [state(200)] },
      ],
      'http://app.test/',
    )

    expect(report).toContain('| S1 | 2 | 2000 | 800 | 200 | 1 | 10× | 4× |')
    expect(report).toContain('| S2 | 1 | 2000 | 800 | 200 | 1 | 10× | 4× |')
    expect(report).toContain(
      '| **All** | 3 | 2000 | 800 | 200 | 1 | 10× | 4× |',
    )
    expect(report).toContain('600 tree tokens, against 6000')
  })
})

describe('measurePage', () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  }, 30_000)

  afterAll(async () => {
    await browser.close()
  })

  it('measures every view of a page', async () => {
    const page = await browser.newPage()
    await page.setContent(`<main class="layout layout--wide">
  <div class="card"><div class="card__body">
    <label for="email">Email</label><input id="email" class="input">
    <button class="btn btn--primary" data-testid="submit">Sign in</button>
  </div></div>
</main>`)

    const measured = await measurePage(page)

    expect(measured.html.chars).toBeGreaterThan(measured.cleanedHtml.chars)
    expect(measured.cleanedHtml.tokens).toBeGreaterThan(measured.tree.tokens)
    expect(measured.tree.tokens).toBeGreaterThan(measured.text.tokens)
    expect(measured.text).toEqual(sizeOf('Email Sign in'))
  })
})
