import { delay } from '@/lib/delay'

export interface User {
  email: string
}

export interface Credentials {
  email: string
  password: string
}

export interface AuthService {
  signIn(credentials: Credentials): Promise<User>
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password')
    this.name = 'InvalidCredentialsError'
  }
}

/**
 * Fake credentials for the test fixture app (see the target app spec, §5).
 * They are not a secret.
 */
export const DEMO_CREDENTIALS: Credentials = {
  email: 'analyst@example.com',
  password: 'Pipeline#2026',
}

/**
 * In-browser stand-in for a real auth API. A fixed delay keeps the loading
 * state visible and identical on every run.
 */
export function createMockAuthService({
  delayMs,
}: {
  delayMs: number
}): AuthService {
  return {
    async signIn({ email, password }) {
      await delay(delayMs)

      const emailMatches = email.trim().toLowerCase() === DEMO_CREDENTIALS.email
      if (!emailMatches || password !== DEMO_CREDENTIALS.password) {
        throw new InvalidCredentialsError()
      }

      return { email: DEMO_CREDENTIALS.email }
    },
  }
}
