import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { quote, toPlaywrightSpec } from './export-spec.ts'
import type { Recording } from './recording.ts'

const OPTIONS = { fixturesPath: '../../target-app/fixtures/' }

function recording(steps: Recording['steps']): Recording {
  return {
    id: 'S9',
    goal: 'Sign in and upload a file.',
    expectedOutcomes: ['Welcome'],
    startPath: '/',
    source: { run: 'run-1', model: 'openai/gpt-oss-20b' },
    steps,
  }
}

describe('quote', () => {
  it.each([
    ['plain', "'plain'"],
    ["it's", "'it\\'s'"],
    ['say "hi"', `'say "hi"'`],
    ['back\\slash', "'back\\\\slash'"],
    ['a\\"b', `'a\\\\"b'`],
    ['line\nbreak', "'line\\nbreak'"],
  ])('quotes %j', (text, expected) => {
    expect(quote(text)).toBe(expected)
    // The literal reads back as the same text.
    const readBack: unknown = runInNewContext(expected)
    expect(readBack).toBe(text)
  })
})

describe('toPlaywrightSpec', () => {
  it('writes each step as a test step with a role locator', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'fill',
          target: { role: 'textbox', name: 'Email' },
          value: 'ana@example.com',
        },
        { type: 'click', target: { role: 'button', name: 'Sign in' } },
        { type: 'assert', text: 'Welcome' },
      ]),
      OPTIONS,
    )

    expect(spec).toContain("test('S9: Sign in and upload a file.'")
    expect(spec).toContain("await page.goto('/')")
    expect(spec).toContain(
      "await page.getByRole('textbox', { name: 'Email', exact: true }).fill('ana@example.com')",
    )
    expect(spec).toContain(`test.step('click button "Sign in"'`)
    expect(spec).toContain(
      "await expect(page.getByText('Welcome').first()).toBeVisible()",
    )
    expect(spec).not.toContain('FIXTURES_DIR')
    expect(spec).not.toContain('secret(')
  })

  it('presses a key on a role locator', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'press',
          target: { role: 'textbox', name: 'What needs to be done?' },
          key: 'Enter',
        },
      ]),
      OPTIONS,
    )

    expect(spec).toContain(
      "await page.getByRole('textbox', { name: 'What needs to be done?', exact: true }).press('Enter')",
    )
  })

  it('puts the position in the locator when a name is not unique', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'click',
          target: { role: 'link', name: 'Upload data', nth: 1 },
        },
      ]),
      OPTIONS,
    )
    expect(spec).toContain(
      "page.getByRole('link', { name: 'Upload data', exact: true }).nth(1).click()",
    )
    expect(spec).toContain('click link "Upload data" (number 2)')
  })

  it('reads secrets from the environment, never from the file', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'fill',
          target: { role: 'textbox', name: 'Password' },
          value: '{{password}}',
        },
      ]),
      OPTIONS,
    )
    expect(spec).toContain(".fill(secret('password'))")
    expect(spec).toContain('function secret(name: string): string')
  })

  it('keeps text around a placeholder', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'fill',
          target: { role: 'textbox', name: 'Token' },
          value: 'Bearer {{token}}',
        },
      ]),
      OPTIONS,
    )
    expect(spec).toContain(".fill('Bearer ' + secret('token'))")
  })

  it('uploads files from the fixture folder', () => {
    const spec = toPlaywrightSpec(
      recording([
        {
          type: 'upload',
          target: { role: 'button', name: 'CSV file' },
          file: 'sales-warnings.csv',
        },
      ]),
      OPTIONS,
    )
    expect(spec).toContain(
      "const FIXTURES_DIR = fileURLToPath(new URL('../../target-app/fixtures/', import.meta.url))",
    )
    expect(spec).toContain(
      ".setInputFiles(join(FIXTURES_DIR, 'sales-warnings.csv'))",
    )
  })
})
