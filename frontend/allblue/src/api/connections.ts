import { useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { apiGet } from "./client";

/** 로봇 연결 상태 값 목록. 범례와 응답 값 검증에 쓴다. */
export const CONNECTION_STATES = [
  "normal",
  "delayed",
  "disconnected",
  "unknown",
] as const;

/**
 * 로봇 연결 상태. `"unknown"`은 서버가 판단할 수 없던 상태(서버 중지·재시작 직후)다.
 *
 * @see docs/communication_spec.md "4-2-2. connection", "3-10. 연결 상태 타임라인"
 */
export type ConnectionState = (typeof CONNECTION_STATES)[number];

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
 * 연결 상태 요약과 타임라인을 무효화해 화면에 있는 것은 다시 받게 한다.
 * SSE `connection` 이벤트 때 쓴다. 최근 상태(latest)는 이벤트 값으로 바로 맞추므로 포함하지 않는다.
 */
export function invalidateConnectionHistory(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: connectionKeys.summary() });
  void queryClient.invalidateQueries({ queryKey: connectionKeys.timeline() });
}

/** 연결 상태 쿼리(최근 상태, 요약, 타임라인)를 모두 무효화한다. SSE 재연결 때 쓴다. */
export function invalidateAllConnections(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: connectionKeys.all });
}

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

/**
 * `GET /api/connections/summary` 응답. 최근 6시간 기준이다.
 *
 * @see docs/communication_spec.md "3-9. 연결 상태 요약"
 */
export type ConnectionSummaryResponse = {
  /** 가동률(0~1). 판단할 기록이 없으면 null */
  uptime_ratio: number | null;
  disconnect_count: number;
  /** 평균 끊김 시간(ms) */
  avg_disconnect_ms: number;
  /** 가장 긴 끊김 시간(ms) */
  max_disconnect_ms: number;
  /** 가장 최근 끊김. 24시간 동안 끊긴 적이 없으면 null */
  last_disconnect: {
    /** 끊김 시작 시각 (ISO 8601, KST 오프셋) */
    started_at: string;
    /** 지금도 끊겨 있는지 */
    ongoing: boolean;
  } | null;
};

/** 타임라인 구간 하나 */
export type ConnectionSegment = {
  state: ConnectionState;
  /** 구간 시작 (ISO 8601, KST 오프셋) */
  start: string;
  /** 구간 끝. 진행 중인 마지막 구간이면 null */
  end: string | null;
};

/**
 * `GET /api/connections/timeline` 응답. 최근 6시간을 상태별 구간으로 나눈다. 구간 상태는 맞춘 값(소문자)이다.
 *
 * @see docs/communication_spec.md "3-10. 연결 상태 타임라인"
 */
export type ConnectionTimelineResponse = {
  window_start: string;
  window_end: string;
  segments: ConnectionSegment[];
};

type ConnectionTimelineBody = Omit<ConnectionTimelineResponse, "segments"> & {
  /** 상태가 대문자(`"NORMAL"`)로 온다. */
  segments: (Omit<ConnectionSegment, "state"> & { state: string })[];
};

/**
 * 최근 6시간 연결 상태 요약을 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchConnectionSummary(
  signal?: AbortSignal,
): Promise<ConnectionSummaryResponse> {
  return apiGet<ConnectionSummaryResponse>("/api/connections/summary", signal);
}

/**
 * 최근 6시간 연결 상태 타임라인을 가져온다.
 *
 * @returns 모르는 상태 값의 구간은 `"unknown"`으로 둔다.
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function fetchConnectionTimeline(
  signal?: AbortSignal,
): Promise<ConnectionTimelineResponse> {
  const body = await apiGet<ConnectionTimelineBody>(
    "/api/connections/timeline",
    signal,
  );
  return {
    ...body,
    segments: body.segments.map((segment) => ({
      ...segment,
      state: toConnectionState(segment.state) ?? "unknown",
    })),
  };
}

/** 연결 상태 요약 쿼리. SSE `connection` 이벤트가 오면 무효화된다. */
export function useConnectionSummary() {
  return useQuery({
    queryKey: connectionKeys.summary(),
    queryFn: ({ signal }) => fetchConnectionSummary(signal),
  });
}

/** 연결 상태 타임라인 쿼리. SSE `connection` 이벤트가 오면 무효화된다. */
export function useConnectionTimeline() {
  return useQuery({
    queryKey: connectionKeys.timeline(),
    queryFn: ({ signal }) => fetchConnectionTimeline(signal),
  });
}
