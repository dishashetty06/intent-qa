import { useQuery } from '@tanstack/react-query'
import { useServices } from '@/api/services-context'

export const RUNS_QUERY_KEY = ['runs'] as const

export function useRunsQuery() {
  const { runs } = useServices()
  return useQuery({ queryKey: RUNS_QUERY_KEY, queryFn: () => runs.listRuns() })
}
