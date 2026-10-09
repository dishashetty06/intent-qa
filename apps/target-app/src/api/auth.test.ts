import { describe, expect, it } from 'vitest'
import {
  createMockAuthService,
  DEMO_CREDENTIALS,
  InvalidCredentialsError,
} from './auth'

const authService = createMockAuthService({ delayMs: 0 })

describe('mock auth service', () => {
  it('signs in with the demo credentials', async () => {
    await expect(authService.signIn(DEMO_CREDENTIALS)).resolves.toEqual({
      email: DEMO_CREDENTIALS.email,
    })
  })

  it('ignores case and surrounding spaces in the email', async () => {
    await expect(
      authService.signIn({
        email: '  Analyst@Example.com ',
        password: DEMO_CREDENTIALS.password,
      }),
    ).resolves.toEqual({ email: DEMO_CREDENTIALS.email })
  })

  it('rejects a wrong password', async () => {
    await expect(
      authService.signIn({ ...DEMO_CREDENTIALS, password: 'wrong' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError)
  })

  it('rejects an unknown email', async () => {
    await expect(
      authService.signIn({ ...DEMO_CREDENTIALS, email: 'someone@example.com' }),
    ).rejects.toThrow('Invalid email or password')
  })
})
