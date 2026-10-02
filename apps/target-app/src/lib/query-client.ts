import { QueryClient } from '@tanstack/react-query'

/**
 * The target app must behave identically on every test run, so background
 * behaviour that depends on timing or focus (retries, refetch on window focus)
 * is switched off.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  })
}
