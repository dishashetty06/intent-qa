import { Navigate } from 'react-router'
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

export function LoginPage() {
  const { user } = useAuth()

  // Also runs right after a successful sign in, when `user` becomes set
  // (AC-1.1: the user lands on the Pipelines page).
  if (user) {
    return <Navigate to="/pipelines" replace />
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
