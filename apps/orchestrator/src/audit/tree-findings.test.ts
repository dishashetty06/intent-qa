import { chromium, type Browser } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { findTreeIssues } from './tree-findings.ts'

describe('findTreeIssues', () => {
  it('finds nothing on a page whose controls all have unique names', () => {
    const snapshot = [
      '- main [ref=e3]:',
      '  - heading "Sign in" [level=1] [ref=e7]',
      '  - textbox "Email" [ref=e13]',
      '  - button "Sign in" [ref=e17]',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([])
  })

  it('finds a control without a name', () => {
    const snapshot = ['- main [ref=e3]:', '  - button [ref=e4]'].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([
      { rule: 'unnamed-control', element: 'button', count: 1 },
    ])
  })

  it('counts unnamed controls of the same role once', () => {
    const snapshot = [
      '- main [ref=e3]:',
      '  - textbox [ref=e4]',
      '  - textbox [ref=e5]',
      '  - button [ref=e6]',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([
      { rule: 'unnamed-control', element: 'textbox', count: 2 },
      { rule: 'unnamed-control', element: 'button', count: 1 },
    ])
  })

  it('finds controls that share a role and name', () => {
    const snapshot = [
      '- list [ref=e35]:',
      '  - listitem [ref=e36]:',
      '    - link "Upload data" [ref=e60] [cursor=pointer]:',
      '      - /url: /pipelines/customer-import/upload',
      '  - listitem [ref=e61]:',
      '    - link "Upload data" [ref=e88] [cursor=pointer]:',
      '      - /url: /pipelines/sales-transactions/upload',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([
      { rule: 'ambiguous-name', element: 'link "Upload data"', count: 2 },
    ])
  })

  it('does not count a heading and a button with the same name', () => {
    const snapshot = [
      '- heading "Sign in" [level=1] [ref=e7]',
      '- button "Sign in" [ref=e17]',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([])
  })

  it('finds an element that looks clickable but is not a control', () => {
    const snapshot = [
      '- main [ref=e3]:',
      '  - generic [ref=e9] [cursor=pointer]: Delete',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([
      { rule: 'clickable-without-role', element: 'generic', count: 1 },
    ])
  })

  it('ignores elements without a ref, such as the page behind a modal', () => {
    const snapshot = [
      '- generic:',
      '  - main:',
      '    - link:',
      '      - /url: /pipelines',
      '      - text: Back to Pipelines',
      '    - button',
      '- alertdialog "Pipeline warnings" [ref=e2]:',
      '  - button "Run anyway" [ref=e9]',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([])
  })

  it('ignores clickable elements inside a control', () => {
    const snapshot = [
      '- link "Open" [ref=e4] [cursor=pointer]:',
      '  - generic [ref=e5] [cursor=pointer]: Open',
    ].join('\n')

    expect(findTreeIssues(snapshot)).toEqual([])
  })
})

describe('findTreeIssues on a real page', () => {
  let browser: Browser

  beforeAll(async () => {
    browser = await chromium.launch()
  }, 30_000)

  afterAll(async () => {
    await browser.close()
  })

  it('finds the problems in the snapshot that the agent sees', async () => {
    const page = await browser.newPage()
    await page.setContent(`
      <main>
        <button><svg width="10" height="10"></svg></button>
        <div style="cursor: pointer" onclick="void 0">Delete</div>
        <a href="/a">More</a>
        <a href="/b">More</a>
        <a href="/c"><span>Help</span></a>
        <label>Email <input type="email"></label>
      </main>
    `)

    const findings = findTreeIssues(await page.ariaSnapshot({ mode: 'ai' }))
    await page.close()

    expect(findings).toEqual([
      { rule: 'unnamed-control', element: 'button', count: 1 },
      { rule: 'ambiguous-name', element: 'link "More"', count: 2 },
      { rule: 'clickable-without-role', element: 'generic', count: 1 },
    ])
  })
})
