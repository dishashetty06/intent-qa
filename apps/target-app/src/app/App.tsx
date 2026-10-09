import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createMockAuthService } from '@/api/auth'
import { createMockRunsService } from '@/api/runs'
import { ServicesContext, type Services } from '@/api/services-context'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { createQueryClient } from '@/lib/query-client'
import { routes } from './routes'

// A fixed delay makes the loading state visible and the same on every run.
const MOCK_API_DELAY_MS = 300

const router = createBrowserRouter(routes)
const queryClient = createQueryClient()
const authService = createMockAuthService({ delayMs: MOCK_API_DELAY_MS })
const services: Services = {
  runs: createMockRunsService({ delayMs: MOCK_API_DELAY_MS }),
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ServicesContext value={services}>
        <AuthProvider service={authService}>
          <RouterProvider router={router} />
        </AuthProvider>
      </ServicesContext>
    </QueryClientProvider>
  )
}
