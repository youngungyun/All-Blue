import { useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { apiGet } from "./client";

/**
 * 로봇 연결 상태. `"unknown"`은 서버가 판단할 수 없던 상태(서버 중지·재시작 직후)다.
 *
 * @see docs/communication_spec.md "4-2-2. connection", "3-10. 연결 상태 타임라인"
 */
export type ConnectionState = "normal" | "delayed" | "disconnected" | "unknown";

const CONNECTION_STATES: readonly ConnectionState[] = [
  "normal",
  "delayed",
  "disconnected",
  "unknown",
];

/**
 * 서버가 보낸 연결 상태 문자열을 `ConnectionState`로 맞춘다.
 * SSE는 소문자(`"normal"`), REST(latest, 타임라인)는 대문자(`"NORMAL"`)로 온다.
 *
 * @returns 모르는 값이면 `null`
 */
export function toConnectionState(raw: unknown): ConnectionState | null {
  if (typeof raw !== "string") {
    return null;
  }
  const lower = raw.toLowerCase();
  return CONNECTION_STATES.find((state) => state === lower) ?? null;
}

/**
 * `GET /api/connections/latest` 응답. 백엔드 실제 응답 기준이며 명세 3-1 예시(`status`, `latency`)와 다르다.
 *
 * @see docs/communication_spec.md "3-1. 가장 최근의 로봇 연결 상태"
 */
type LatestConnectionBody = {
  /** 대문자(`"NORMAL"`)로 온다. */
  state: string;
  since_last_heartbeat_ms: number | null;
};

/** 화면에서 쓰는 로봇 연결 상태. latest 응답을 맞춘 값이고, 이후 SSE `connection`으로 갱신된다. */
export type LatestConnection = {
  state: ConnectionState;
  /** 마지막 heartbeat 뒤 지난 시간(ms). 받은 적이 없거나 SSE로 갱신된 뒤에는 null */
  since_last_heartbeat_ms: number | null;
};

/** 연결 상태 쿼리 key 팩토리 */
export const connectionKeys = {
  all: ["connections"] as const,
  latest: () => [...connectionKeys.all, "latest"] as const,
  summary: () => [...connectionKeys.all, "summary"] as const,
  timeline: () => [...connectionKeys.all, "timeline"] as const,
};

/**
 * 가장 최근의 로봇 연결 상태를 가져온다.
 *
 * @returns 모르는 상태 값이면 `state`를 `"unknown"`으로 둔다.
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function fetchLatestConnection(
  signal?: AbortSignal,
): Promise<LatestConnection> {
  const body = await apiGet<LatestConnectionBody>(
    "/api/connections/latest",
    signal,
  );
  return {
    state: toConnectionState(body.state) ?? "unknown",
    since_last_heartbeat_ms: body.since_last_heartbeat_ms,
  };
}

/**
 * SSE `connection` 이벤트로 latest 캐시를 바꾼다.
 * 진행 중인 latest 요청을 먼저 취소해서, 늦게 온 REST 응답이 더 새로운 SSE 값을 덮어쓰지 않게 한다.
 */
export function setLatestConnectionState(
  queryClient: QueryClient,
  state: ConnectionState,
) {
  void queryClient.cancelQueries({ queryKey: connectionKeys.latest() });
  queryClient.setQueryData<LatestConnection>(connectionKeys.latest(), {
    state,
    since_last_heartbeat_ms: null,
  });
}

/**
 * 로봇 연결 상태 쿼리. 진입 시 한 번 받고 이후에는 SSE가 캐시를 갱신하므로
 * 오래됐다고 다시 부르지 않는다(`staleTime: Infinity`). SSE 재연결 때만 무효화로 다시 받는다.
 */
export function useLatestConnection() {
  return useQuery({
    queryKey: connectionKeys.latest(),
    queryFn: ({ signal }) => fetchLatestConnection(signal),
    staleTime: Infinity,
  });
}
