/**
 * Finds the ref of an element in an accessibility snapshot, for example
 * `refOf(snapshot, 'button "Sign in"')`. Attributes may stand between the name
 * and the ref, as in `button "Sign in" [active] [ref=e8]`.
 */
export function refOf(snapshot: string, element: string): string {
  const escaped = element.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(
    `${escaped}(?: \\[(?!ref=)[^\\]]*\\])* \\[ref=(\\w+)\\]`,
  )
  const ref = pattern.exec(snapshot)?.[1]
  if (ref === undefined) {
    throw new Error(`No ref for ${element} in:\n${snapshot}`)
  }
  return ref
}
