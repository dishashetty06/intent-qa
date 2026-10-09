import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { observe } from './observer.ts'

const LOGIN_FORM = `
  <title>Sign in</title>
  <main>
    <h1>Sign in</h1>
    <label for="email">Email</label>
    <input id="email" type="email">
    <button type="submit">Sign in</button>
  </main>
`

function refOf(snapshot: string, element: string): string {
  const escaped = element.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`${escaped} \\[ref=(\\w+)\\]`).exec(snapshot)
  if (!match?.[1]) {
    throw new Error(`No ref for ${element} in:\n${snapshot}`)
  }
  return match[1]
}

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
