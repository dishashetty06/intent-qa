import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createMockAuthService, DEMO_CREDENTIALS } from '@/api/auth'
import { createMockRunsService } from '@/api/runs'
import { ServicesContext, type Services } from '@/api/services-context'
import { routes } from '@/app/routes'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { writeSession } from '@/features/auth/session-storage'
import { createQueryClient } from '@/lib/query-client'

interface RenderRouteOptions {
  /** Starts the test with a stored session for the demo user. */
  signedIn?: boolean
  /** Prepared services, for example a runs service that already has runs. */
  services?: Services
}

/**
 * Renders the real route tree at `path` with fresh providers and services, so
 * each test starts from a clean router history, query cache and run list.
 * Returns the services so tests can inspect what the page did.
 */
export function renderRoute(
  path = '/',
  {
    signedIn = false,
    services = { runs: createMockRunsService({ delayMs: 0 }) },
  }: RenderRouteOptions = {},
) {
  if (signedIn) {
    writeSession(window.sessionStorage, { email: DEMO_CREDENTIALS.email })
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] })

  const result = render(
    <QueryClientProvider client={createQueryClient()}>
      <ServicesContext value={services}>
        <AuthProvider service={createMockAuthService({ delayMs: 0 })}>
          <RouterProvider router={router} />
        </AuthProvider>
      </ServicesContext>
    </QueryClientProvider>,
  )

  return { ...result, services }
}
