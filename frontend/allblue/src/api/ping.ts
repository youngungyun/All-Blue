import { useQuery } from '@tanstack/react-query'
import { apiGet } from './client'

// docs/communication_spec.md "3-12. 서버 상태 확인"
export type PingResponse = {
  status: 'ok'
  server_time: string
}

export const pingKeys = {
  all: ['ping'] as const,
}

export function fetchPing(signal?: AbortSignal): Promise<PingResponse> {
  return apiGet<PingResponse>('/api/ping', signal)
}

export function usePing() {
  return useQuery({
    queryKey: pingKeys.all,
    queryFn: ({ signal }) => fetchPing(signal),
  })
}
