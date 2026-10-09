import { Navigate, useLocation } from 'react-router'
import { DocumentTitle } from '@/components/DocumentTitle'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAuth } from '@/features/auth/auth-context'
import { LoginForm } from '@/features/auth/LoginForm'
import { getRedirectPath } from '@/features/auth/redirect'

export function LoginPage() {
  const { user } = useAuth()
  const location = useLocation()

  // Also runs right after a successful sign in, when `user` becomes set.
  if (user) {
    return <Navigate to={getRedirectPath(location.state)} replace />
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <DocumentTitle title="Sign in" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold">Sign in</h1>
          </CardTitle>
          <CardDescription>Sign in to Pipeline Console.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  )
}
