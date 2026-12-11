import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from 'playwright'
import type { Action } from './actions.ts'
import { resolveSecrets, type Secrets } from './secrets.ts'

export interface ExecutorOptions {
  /** Folder with the only files that `upload` may use. */
  fixturesDir: string
  /** Values for `{{name}}` placeholders. They never go to the model. */
  secrets: Secrets
  /** Time limit for each browser action, in milliseconds. */
  actionTimeoutMs: number
}

/** What happened when the executor carried out one action. */
export interface ActionResult {
  ok: boolean
  /** A short description for the model. It never contains filled values. */
  message: string
}

/** Returns the path of an allowed fixture file, or null. */
function fixturePath(fixturesDir: string, file: string): string | null {
  // Only a plain file name that exists in the folder: no paths, no `..`.
  const allowed = readdirSync(fixturesDir)
  return allowed.includes(file) ? join(fixturesDir, file) : null
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.split('\n')[0] ?? message
}

/** Finds the element that an action names in its ref field. */
export type Locate = (ref: string) => Locator

/**
 * Carries out one action. A failure, such as a missing element, is a result
 * and not an exception, so that the agent can see it and try something else.
 * `finish` needs no browser work: the agent loop handles it.
 * By default a ref is a snapshot ref. A replay passes its own `locate`.
 */
export async function execute(
  page: Page,
  action: Action,
  options: ExecutorOptions,
  locate: Locate = (ref) => page.getByRef(ref),
): Promise<ActionResult> {
  const timeout = options.actionTimeoutMs

  try {
    switch (action.type) {
      case 'click':
        await locate(action.ref).click({ timeout })
        return { ok: true, message: `Clicked ${action.ref}.` }

      case 'fill': {
        const resolved = resolveSecrets(action.value, options.secrets)
        if (!resolved.ok) {
          return { ok: false, message: resolved.error }
        }
        await locate(action.ref).fill(resolved.value, { timeout })
        return { ok: true, message: `Filled ${action.ref}.` }
      }

      case 'upload': {
        const path = fixturePath(options.fixturesDir, action.file)
        if (path === null) {
          return {
            ok: false,
            message: `File "${action.file}" is not in the allowed fixture files.`,
          }
        }
        await locate(action.ref).setInputFiles(path, { timeout })
        return { ok: true, message: `Chose ${action.file} in ${action.ref}.` }
      }

      case 'press':
        await locate(action.ref).press(action.key, { timeout })
        return { ok: true, message: `Pressed ${action.key} in ${action.ref}.` }

      case 'assert': {
        const target = page.getByText(action.text).first()
        try {
          await target.waitFor({ state: 'visible', timeout })
          return { ok: true, message: `"${action.text}" is visible.` }
        } catch {
          return { ok: false, message: `"${action.text}" is not visible.` }
        }
      }

      case 'finish':
        return { ok: true, message: `Finished with ${action.verdict}.` }
    }
  } catch (error) {
    return { ok: false, message: firstLine(error) }
  }
}
