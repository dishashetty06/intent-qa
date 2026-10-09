import type { User } from '@/api/auth'

const SESSION_KEY = 'pipeline-console:session'

function isUser(value: unknown): value is User {
  return (
    typeof value === 'object' &&
    value !== null &&
    'email' in value &&
    typeof value.email === 'string'
  )
}

/** Returns the stored user, or null if there is none or it is unreadable. */
export function readSession(storage: Storage): User | null {
  try {
    const raw = storage.getItem(SESSION_KEY)
    if (raw === null) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    return isUser(parsed) ? parsed : null
  } catch {
    return null
  }
}

// Storage can throw (for example when the browser blocks it). The session then
// lasts only until the page reloads, which is acceptable for this app.
export function writeSession(storage: Storage, user: User): void {
  try {
    storage.setItem(SESSION_KEY, JSON.stringify(user))
  } catch {
    // Ignore: see the comment above.
  }
}

export function clearSession(storage: Storage): void {
  try {
    storage.removeItem(SESSION_KEY)
  } catch {
    // Ignore: see the comment above writeSession.
  }
}
