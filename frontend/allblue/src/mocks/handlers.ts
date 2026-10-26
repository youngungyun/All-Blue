import type { AnyHandler } from 'msw'
import { http, HttpResponse } from 'msw/http'

const baseUrl = import.meta.env.VITE_API_BASE_URL

// docs/communication_spec.md의 "서버 - 대시보드 간 API 명세서"와 같은 응답을 돌려주는 핸들러를 모은다.
// 테스트에서 특정 응답이 필요하면 server.use(...)로 덮어쓴다.
export const handlers: AnyHandler[] = [
  http.get(`${baseUrl}/api/ping`, () =>
    HttpResponse.json({
      status: 'ok',
      server_time: '2026-10-19T09:35:00.000+09:00',
    }),
  ),
]
