export const DEFAULT_SIGNED_IN_PATH = '/pipelines'

/**
 * Reads the page the user asked for before they were sent to sign in. Only
 * same-site paths are accepted, so a crafted link cannot redirect off the app.
 */
export function getRedirectPath(locationState: unknown): string {
  if (
    typeof locationState === 'object' &&
    locationState !== null &&
    'from' in locationState &&
    typeof locationState.from === 'string' &&
    locationState.from.startsWith('/') &&
    !locationState.from.startsWith('//')
  ) {
    return locationState.from
  }
  return DEFAULT_SIGNED_IN_PATH
}
