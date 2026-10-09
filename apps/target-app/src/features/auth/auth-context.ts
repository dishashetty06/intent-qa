import { createContext, useContext } from 'react'
import type { Credentials, User } from '@/api/auth'

export interface AuthContextValue {
  user: User | null
  signIn: (credentials: Credentials) => Promise<void>
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return value
}
