import { createContext, useContext } from 'react'
import type { RunsService } from './runs'

/** Data services the pages use, injected so tests can supply fresh ones. */
export interface Services {
  runs: RunsService
}

export const ServicesContext = createContext<Services | null>(null)

export function useServices(): Services {
  const services = useContext(ServicesContext)
  if (!services) {
    throw new Error('useServices must be used inside <ServicesContext>')
  }
  return services
}
