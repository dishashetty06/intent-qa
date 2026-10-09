import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createMockAuthService, DEMO_CREDENTIALS } from '@/api/auth'
import { routes } from '@/app/routes'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { writeSession } from '@/features/auth/session-storage'
import { createQueryClient } from '@/lib/query-client'

interface RenderRouteOptions {
  /** Starts the test with a stored session for the demo user. */
  signedIn?: boolean
}

/**
 * Renders the real route tree at `path` with fresh providers, so each test
 * starts from a clean router history and an empty query cache.
 */
export function renderRoute(
  path = '/',
  { signedIn = false }: RenderRouteOptions = {},
) {
  if (signedIn) {
    writeSession(window.sessionStorage, { email: DEMO_CREDENTIALS.email })
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })

  return render(
    <QueryClientProvider client={createQueryClient()}>
      <AuthProvider service={createMockAuthService({ delayMs: 0 })}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
}
