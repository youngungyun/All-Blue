import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";

/**
 * `GET /api/ping` 응답.
 */
export type PingResponse = {
  /** 항상 `"ok"` */
  status: "ok";
  /** 응답 시점의 서버 시각 (ISO 8601, KST 오프셋) */
  server_time: string;
};

/** ping 쿼리 key 팩토리 */
export const pingKeys = {
  all: ["ping"] as const,
};

/** 서버 상태를 확인한다. */
export function fetchPing(signal?: AbortSignal): Promise<PingResponse> {
  return apiGet<PingResponse>("/api/ping", signal);
}

/** 서버 상태 쿼리. 배포 확인 페이지에서 쓴다. */
export function usePing() {
  return useQuery({
    queryKey: pingKeys.all,
    queryFn: ({ signal }) => fetchPing(signal),
  });
}
