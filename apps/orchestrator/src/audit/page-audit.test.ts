import { chromium, type Browser } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { auditPage } from './page-audit.ts'

describe('auditPage', () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  }, 30_000)

  afterAll(async () => {
    await browser.close()
  })

  async function audit(html: string) {
    // axe-core opens a helper page, which a context needs to allow.
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.setContent(html)
    try {
      return await auditPage(page)
    } finally {
      await context.close()
    }
  }

  it('finds no problems on an accessible page', async () => {
    const issues = await audit(`
      <html lang="en"><head><title>Sign in</title></head><body>
        <main>
          <h1>Sign in</h1>
          <label for="email">Email</label>
          <input id="email" type="email">
          <button>Sign in</button>
        </main>
      </body></html>
    `)

    expect(issues).toEqual([])
  })

  it('reports axe-core and tree problems of the same control', async () => {
    const issues = await audit(`
      <html lang="en"><head><title>Upload</title></head><body>
        <main>
          <h1>Upload</h1>
          <input id="file-name" type="text">
          <button><svg width="10" height="10"></svg></button>
        </main>
      </body></html>
    `)

    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'axe',
          rule: 'label',
          element: '#file-name',
        }),
        expect.objectContaining({
          source: 'axe',
          rule: 'button-name',
          impact: 'critical',
        }),
        expect.objectContaining({
          source: 'tree',
          rule: 'unnamed-control',
          element: 'textbox',
          impact: 'serious',
        }),
        expect.objectContaining({
          source: 'tree',
          rule: 'unnamed-control',
          element: 'button',
        }),
      ]),
    )
  })

  it('counts controls that share a name in one issue', async () => {
    const issues = await audit(`
      <html lang="en"><head><title>Links</title></head><body>
        <main><h1>Links</h1><a href="/a">More</a> <a href="/b">More</a></main>
      </body></html>
    `)

    expect(issues).toContainEqual(
      expect.objectContaining({
        source: 'tree',
        rule: 'ambiguous-name',
        element: 'link "More" (2 on the page)',
      }),
    )
  })
})
