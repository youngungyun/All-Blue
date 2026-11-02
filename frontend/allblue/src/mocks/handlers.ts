import type { AnyHandler } from "msw";
import { http, HttpResponse } from "msw/http";

const baseUrl = import.meta.env.VITE_API_BASE_URL;

/** `GET /api/connections/latest`의 백엔드 실제 응답 형태. 상태는 대문자로 온다. */
const latestConnection = {
  state: "NORMAL",
  since_last_heartbeat_ms: 153,
};

/**
 * 테스트에서 특정 응답이 필요하면 `server.use(...)`로 덮어쓴다.
 */
export const handlers: AnyHandler[] = [
  http.get(`${baseUrl}/api/ping`, () =>
    HttpResponse.json({
      status: "ok",
      server_time: "2026-10-19T09:35:00.000+09:00",
    }),
  ),
  http.get(`${baseUrl}/api/connections/latest`, () =>
    HttpResponse.json(latestConnection),
  ),
];
