import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { execute, resolveSecrets, type ExecutorOptions } from './executor.ts'
import { observe } from './observer.ts'

const TEST_PAGE = `
  <main>
    <p id="status">Ready</p>
    <button onclick="document.getElementById('status').textContent = 'Saved'">Save</button>
    <label for="password">Password</label>
    <input id="password" type="password">
    <label for="file">CSV file</label>
    <input id="file" type="file">
  </main>
`

describe('execute', () => {
  let browser: Browser
  let page: Page
  let fixturesDir: string
  let options: ExecutorOptions

  beforeAll(async () => {
    browser = await chromium.launch()
    fixturesDir = mkdtempSync(join(tmpdir(), 'executor-fixtures-'))
    writeFileSync(join(fixturesDir, 'data.csv'), 'a,b\n1,2\n')
    options = {
      fixturesDir,
      secrets: { password: 'Pipeline#2026' },
      actionTimeoutMs: 1_000,
    }
  }, 30_000)

  afterAll(async () => {
    await browser.close()
    rmSync(fixturesDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    page = await browser.newPage()
    await page.setContent(TEST_PAGE)
  })

  async function refOf(element: string): Promise<string> {
    const { snapshot } = await observe(page)
    const match = new RegExp(`${element} \\[ref=(\\w+)\\]`).exec(snapshot)
    if (!match?.[1]) {
      throw new Error(`No ref for ${element} in:\n${snapshot}`)
    }
    return match[1]
  }

  it('clicks an element by its ref', async () => {
    const ref = await refOf('button "Save"')

    const result = await execute(page, { type: 'click', ref }, options)

    expect(result).toEqual({ ok: true, message: `Clicked ${ref}.` })
    expect(await page.locator('#status').textContent()).toBe('Saved')
  })

  it('fills a secret without putting its value in the message', async () => {
    const ref = await refOf('textbox "Password"')

    const result = await execute(
      page,
      { type: 'fill', ref, value: '{{password}}' },
      options,
    )

    expect(result).toEqual({ ok: true, message: `Filled ${ref}.` })
    expect(await page.locator('#password').inputValue()).toBe('Pipeline#2026')
  })

  it('uploads an allowed fixture file', async () => {
    const ref = await refOf('button "CSV file"')

    const result = await execute(
      page,
      { type: 'upload', ref, file: 'data.csv' },
      options,
    )

    expect(result.ok).toBe(true)
    // Browsers report a chosen file as C:\fakepath\<name>.
    expect(await page.locator('#file').inputValue()).toMatch(/data\.csv$/)
  })

  it.each(['missing.csv', '../secret.csv', 'C:\\Windows\\win.ini'])(
    'refuses to upload %s',
    async (file) => {
      const ref = await refOf('button "CSV file"')

      const result = await execute(page, { type: 'upload', ref, file }, options)

      expect(result).toEqual({
        ok: false,
        message: `File "${file}" is not in the allowed fixture files.`,
      })
    },
  )

  it('passes an assert on visible text and fails one on missing text', async () => {
    expect(
      await execute(page, { type: 'assert', text: 'Ready' }, options),
    ).toEqual({ ok: true, message: '"Ready" is visible.' })
    expect(
      await execute(page, { type: 'assert', text: 'Saved' }, options),
    ).toEqual({ ok: false, message: '"Saved" is not visible.' })
  })

  it('reports an unknown ref as a failed result, not an exception', async () => {
    await observe(page)

    const result = await execute(page, { type: 'click', ref: 'e999' }, options)

    expect(result.ok).toBe(false)
    expect(result.message).not.toBe('')
  })
})

describe('resolveSecrets', () => {
  const secrets = { password: 'p4ss', user: 'ana' }

  it('replaces every known placeholder', () => {
    expect(resolveSecrets('{{user}}:{{password}}', secrets)).toEqual({
      ok: true,
      value: 'ana:p4ss',
    })
  })

  it('leaves text without placeholders unchanged', () => {
    expect(resolveSecrets('plain', secrets)).toEqual({
      ok: true,
      value: 'plain',
    })
  })

  it('names unknown placeholders', () => {
    expect(resolveSecrets('{{token}}', secrets)).toEqual({
      ok: false,
      error: 'Unknown placeholder {{token}}',
    })
  })
})
