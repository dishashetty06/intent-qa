import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  createMockAuthService,
  DEMO_CREDENTIALS,
  InvalidCredentialsError,
} from '@/api/auth'
import { useAuth } from './auth-context'
import { AuthProvider } from './AuthProvider'
import { readSession, writeSession } from './session-storage'

const storage = window.sessionStorage
const service = createMockAuthService({ delayMs: 0 })

function wrapper({ children }: { children: ReactNode }) {
  return (
    <AuthProvider service={service} storage={storage}>
      {children}
    </AuthProvider>
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('starts signed out when no session is stored', () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toBeNull()
  })

  it('restores a stored session', () => {
    writeSession(storage, { email: DEMO_CREDENTIALS.email })

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toEqual({ email: DEMO_CREDENTIALS.email })
  })

  it('signs in and stores the session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    await act(() => result.current.signIn(DEMO_CREDENTIALS))

    expect(result.current.user).toEqual({ email: DEMO_CREDENTIALS.email })
    expect(readSession(storage)).toEqual({ email: DEMO_CREDENTIALS.email })
  })

  it('stays signed out when the credentials are wrong', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })

    await expect(
      act(() =>
        result.current.signIn({ ...DEMO_CREDENTIALS, password: 'wrong' }),
      ),
    ).rejects.toBeInstanceOf(InvalidCredentialsError)
    expect(result.current.user).toBeNull()
    expect(readSession(storage)).toBeNull()
  })

  it('signs out and clears the session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper })
    await act(() => result.current.signIn(DEMO_CREDENTIALS))

    act(() => {
      result.current.signOut()
    })

    expect(result.current.user).toBeNull()
    expect(readSession(storage)).toBeNull()
  })

  it('fails loudly when used outside the provider', () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth must be used inside <AuthProvider>',
    )
  })
})
