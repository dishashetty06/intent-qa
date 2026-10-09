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

export async function observe(page: Page): Promise<Observation> {
  return {
    url: page.url(),
    title: await page.title(),
    snapshot: await page.ariaSnapshot({ mode: 'ai' }),
  }
}
