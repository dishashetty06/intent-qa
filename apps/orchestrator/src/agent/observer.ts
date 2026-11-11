import { setTimeout as sleep } from 'node:timers/promises'
import type { Page } from 'playwright'

/** What the agent sees at one step. */
export interface Observation {
  url: string
  title: string
  /**
   * The accessibility tree of the page, with a reference for each element,
   * for example `button "Sign in" [ref=e17]`. `page.getByRef('e17')` finds the
   * element again.
   */
  snapshot: string
}

export interface SettleOptions {
  /**
   * The page counts as settled when it has not changed for this long. It must
   * be longer than the app's loading states (the target app's mock API waits
   * 300 ms), or a loading state itself looks settled.
   */
  quietMs: number
  /** Stop waiting after this long, even if the page still changes. */
  timeoutMs: number
  /** How often to look at the page. */
  pollMs: number
}

export const DEFAULT_SETTLE: SettleOptions = {
  quietMs: 500,
  timeoutMs: 5_000,
  pollMs: 100,
}

async function readTree(page: Page): Promise<string | null> {
  try {
    // The default mode has no refs, so polling does not replace the refs of
    // the snapshot that the model works with.
    return await page.ariaSnapshot()
  } catch {
    // The page is navigating. Count it as a change.
    return null
  }
}

/**
 * Waits until the accessibility tree has not changed for `quietMs`, so that
 * the next snapshot shows the result of an action and not a loading state.
 * Returns false when the page was still changing at the timeout.
 */
export async function waitForStablePage(
  page: Page,
  { quietMs, timeoutMs, pollMs }: SettleOptions = DEFAULT_SETTLE,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  let last = await readTree(page)
  let unchangedSince = Date.now()

  while (Date.now() < deadline) {
    await sleep(pollMs)
    const current = await readTree(page)
    if (current === null || current !== last) {
      last = current
      unchangedSince = Date.now()
    } else if (Date.now() - unchangedSince >= quietMs) {
      return true
    }
  }
  return false
}

export async function observe(page: Page): Promise<Observation> {
  return {
    url: page.url(),
    title: await page.title(),
    snapshot: await page.ariaSnapshot({ mode: 'ai' }),
  }
}
