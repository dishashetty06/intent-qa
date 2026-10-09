import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type SubmitEvent } from 'react'
import { InvalidCredentialsError, type Credentials } from '@/api/auth'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from './auth-context'

interface FieldErrors {
  email?: string
  password?: string
}

function validate({ email, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {}
  if (email.trim() === '') {
    errors.email = 'Email is required'
  }
  if (password === '') {
    errors.password = 'Password is required'
  }
  return errors
}

function signInErrorMessage(error: Error): string {
  return error instanceof InvalidCredentialsError
    ? error.message
    : 'Sign in failed. Try again.'
}

export function LoginForm() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const signInMutation = useMutation({ mutationFn: signIn })

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const credentials = { email, password }
    const errors = validate(credentials)
    setFieldErrors(errors)

    if (errors.email) {
      emailRef.current?.focus()
      return
    }
    if (errors.password) {
      passwordRef.current?.focus()
      return
    }
    signInMutation.mutate(credentials)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-4">
      {signInMutation.error && (
        <Alert variant="destructive" data-testid="login-error">
          <AlertDescription>
            {signInErrorMessage(signInMutation.error)}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2">
        <Label htmlFor="login-email">Email</Label>
        <Input
          ref={emailRef}
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
          }}
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
          data-testid="login-email"
        />
        {fieldErrors.email && (
          <p id="login-email-error" className="text-sm text-destructive">
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="login-password">Password</Label>
        <Input
          ref={passwordRef}
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
          }}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={
            fieldErrors.password ? 'login-password-error' : undefined
          }
          data-testid="login-password"
        />
        {fieldErrors.password && (
          <p id="login-password-error" className="text-sm text-destructive">
            {fieldErrors.password}
          </p>
        )}
      </div>

      <Button
        type="submit"
        disabled={signInMutation.isPending}
        data-testid="login-submit"
      >
        {signInMutation.isPending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
