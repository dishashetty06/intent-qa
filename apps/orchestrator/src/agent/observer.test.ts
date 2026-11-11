import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { observe, waitForStablePage } from './observer.ts'
import { refOf } from './test-helpers.ts'

const LOGIN_FORM = `
  <title>Sign in</title>
  <main>
    <h1>Sign in</h1>
    <label for="email">Email</label>
    <input id="email" type="email">
    <button type="submit">Sign in</button>
  </main>
`

describe('observe', () => {
  let browser: Browser
  let page: Page

  beforeAll(async () => {
    browser = await chromium.launch()
    page = await browser.newPage()
    await page.setContent(LOGIN_FORM)
  }, 30_000)

  afterAll(async () => {
    await browser.close()
  })

  it('returns the page title and URL', async () => {
    const observation = await observe(page)

    expect(observation.title).toBe('Sign in')
    expect(observation.url).toBe('about:blank')
  })

  it('lists elements by role and name with references', async () => {
    const { snapshot } = await observe(page)

    expect(snapshot).toContain('heading "Sign in" [level=1]')
    expect(refOf(snapshot, 'textbox "Email"')).toMatch(/^e\d+$/)
    expect(refOf(snapshot, 'button "Sign in"')).toMatch(/^e\d+$/)
  })

  it('gives references that page.getByRef can act on', async () => {
    const { snapshot } = await observe(page)

    await page.getByRef(refOf(snapshot, 'textbox "Email"')).fill('a@b.co')

    expect(await page.locator('#email').inputValue()).toBe('a@b.co')
  })
})

describe('waitForStablePage', () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  }, 30_000)

  afterAll(async () => {
    await browser.close()
  })

  // The quiet time must be longer than the loading state (300 ms below), or
  // the loading state itself counts as stable.
  const FAST = { quietMs: 400, timeoutMs: 2_000, pollMs: 50 }

  it('waits until a delayed change has happened', async () => {
    const page = await browser.newPage()
    await page.setContent(`
      <button onclick="this.textContent = 'Saving…';
        setTimeout(() => { this.textContent = 'Saved' }, 300)">Save</button>`)
    await page.getByRole('button', { name: 'Save' }).click()

    expect(await waitForStablePage(page, FAST)).toBe(true)
    expect((await observe(page)).snapshot).toContain('button "Saved"')
  })

  it('gives up at the timeout when the page never stops changing', async () => {
    const page = await browser.newPage()
    await page.setContent(`
      <p id="clock">0</p>
      <script>
        let n = 0
        setInterval(() => { document.getElementById('clock').textContent = ++n }, 20)
      </script>`)

    const started = Date.now()
    expect(await waitForStablePage(page, { ...FAST, timeoutMs: 600 })).toBe(
      false,
    )
    expect(Date.now() - started).toBeLessThan(2_000)
  })
})
