import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";

/** RC 명령 값 목록. SSE 이벤트 검증에 쓴다. */
export const RC_COMMANDS = [
  "forward",
  "backward",
  "left",
  "right",
  "up",
  "down",
  "stop",
  "no_signal",
] as const;

/**
 * RC 명령. 명세는 "문자열"이라고만 해서 값은 백엔드 `RcCommand` enum을 따른다.
 *
 * @see docs/communication_spec.md "4-2-1. state"
 */
export type RcCommand = (typeof RC_COMMANDS)[number];

/** 로봇 자세 각도(도). 각 값은 -180~180이다. */
export type Angle = { roll: number; pitch: number; yaw: number };

/**
 * 로봇 상태 한 건. SSE `state` 이벤트와 리플레이 샘플이 같은 모양이다.
 *
 * @see docs/communication_spec.md "4-2-1. state", "3-11. 로봇 상태 리플레이"
 */
export type RobotState = {
  /** 로봇 측정 시각 (ISO 8601, KST 오프셋) */
  ts: string;
  /** 수심(m). 센서 이상이면 null */
  depth_m: number | null;
  /** 자세 각도. 센서 이상이면 null */
  angle: Angle | null;
  rc: RcCommand;
};

/**
 * `GET /api/robots/replay` 응답. 최근 1시간의 로봇 상태를 시간 오름차순으로 준다.
 *
 * @see docs/communication_spec.md "3-11. 로봇 상태 리플레이"
 */
export type RobotReplayResponse = {
  /** 리플레이 구간 시작 (ISO 8601, KST 오프셋) */
  from: string;
  /** 리플레이 구간 끝 (ISO 8601, KST 오프셋) */
  to: string;
  samples: RobotState[];
};

/** 로봇 상태 쿼리 key 팩토리 */
export const robotKeys = {
  all: ["robots"] as const,
  latest: () => [...robotKeys.all, "latest"] as const,
  replay: () => [...robotKeys.all, "replay"] as const,
};

/**
 * 가장 최근에 저장된 로봇 상태를 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때. 저장된 상태가 없으면 `NOT_FOUND`(404)
 */
export function fetchLatestRobotState(
  signal?: AbortSignal,
): Promise<RobotState> {
  return apiGet<RobotState>("/api/robots/latest", signal);
}

/**
 * 진입 시 보여 줄 로봇 상태 쿼리. 이후에는 SSE `state`가 store를 갱신하므로
 * 오래됐다고 다시 부르지 않는다(`staleTime: Infinity`).
 */
export function useLatestRobotState() {
  return useQuery({
    queryKey: robotKeys.latest(),
    queryFn: ({ signal }) => fetchLatestRobotState(signal),
    staleTime: Infinity,
  });
}

/**
 * 최근 1시간의 로봇 상태를 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchRobotReplay(
  signal?: AbortSignal,
): Promise<RobotReplayResponse> {
  return apiGet<RobotReplayResponse>("/api/robots/replay", signal);
}

/**
 * 리플레이 쿼리. 재생 중에 구간이 바뀌면 안 되므로 저절로 다시 받지 않고, 새로고침 버튼으로만 다시 받는다.
 */
export function useRobotReplay() {
  return useQuery({
    queryKey: robotKeys.replay(),
    queryFn: ({ signal }) => fetchRobotReplay(signal),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
