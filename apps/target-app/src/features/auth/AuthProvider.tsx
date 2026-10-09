import { useMemo, useState, type ReactNode } from 'react'
import type { AuthService, User } from '@/api/auth'
import { AuthContext, type AuthContextValue } from './auth-context'
import { clearSession, readSession, writeSession } from './session-storage'

interface AuthProviderProps {
  service: AuthService
  storage?: Storage
  children: ReactNode
}

export function AuthProvider({
  service,
  storage = window.sessionStorage,
  children,
}: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(() => readSession(storage))

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      signIn: async (credentials) => {
        const signedInUser = await service.signIn(credentials)
        writeSession(storage, signedInUser)
        setUser(signedInUser)
      },
      signOut: () => {
        clearSession(storage)
        setUser(null)
      },
    }),
    [user, service, storage],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
