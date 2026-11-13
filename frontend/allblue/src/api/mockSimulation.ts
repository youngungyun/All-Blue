import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSend } from "./client";

/** 목 수거 기록 간격 값 목록. 선택 버튼 순서와 같다. */
export const MOCK_COLLECTION_INTERVALS = ["fast", "normal", "slow"] as const;

/**
 * 목 수거 기록 간격. `fast` 10초, `normal` 30초, `slow` 1분.
 *
 * 백엔드 `MockCollectionInterval`과 같은 값이다. 통신 명세에는 없는 시연용 API다(Swagger "mock").
 */
export type MockCollectionInterval = (typeof MOCK_COLLECTION_INTERVALS)[number];

/** `GET`·`POST`·`DELETE /api/admin/mock/simulation` 응답 */
export type MockSimulationResponse = {
  running: boolean;
  /** 실행 중이 아니면 null */
  collection_interval: MockCollectionInterval | null;
  /** 시작 시각 (ISO 8601, KST 오프셋). 실행 중이 아니면 null */
  started_at: string | null;
  /** 자동으로 멈추는 시각 (ISO 8601, KST 오프셋). 실행 중이 아니면 null */
  ends_at: string | null;
  /** 이번 실행에서 만든 개수. 실행 중이 아니면 모두 0 */
  counts: {
    heartbeat: number;
    state: number;
    collection: number;
  };
};

/** `POST /api/admin/mock/simulation` 요청 본문 */
export type StartMockSimulationRequest = {
  collection_interval: MockCollectionInterval;
};

/** 목 데이터 생성 쿼리 key 팩토리 */
export const mockSimulationKeys = {
  all: ["mockSimulation"] as const,
  status: () => [...mockSimulationKeys.all, "status"] as const,
};

const PATH = "/api/admin/mock/simulation";

/** 실행 중일 때 만든 개수와 남은 시간을 새로 받는 간격(ms). SSE로 오지 않는 값이라 이 화면에서만 다시 받는다. */
const RUNNING_REFETCH_MS = 2_000;

/**
 * 목 데이터 생성 상태를 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchMockSimulation(
  signal?: AbortSignal,
): Promise<MockSimulationResponse> {
  return apiGet<MockSimulationResponse>(PATH, signal);
}

/**
 * 목 데이터 생성을 시작한다. 이미 실행 중이면 서버가 새 간격으로 다시 시작한다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function startMockSimulation(
  interval: MockCollectionInterval,
): Promise<MockSimulationResponse> {
  const body: StartMockSimulationRequest = { collection_interval: interval };
  return (await apiSend<MockSimulationResponse>(
    "POST",
    PATH,
    body,
  )) as MockSimulationResponse;
}

/**
 * 목 데이터 생성을 멈춘다. 실행 중이 아니어도 성공한다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export async function stopMockSimulation(): Promise<MockSimulationResponse> {
  return (await apiSend<MockSimulationResponse>(
    "DELETE",
    PATH,
  )) as MockSimulationResponse;
}

/** 목 데이터 생성 상태 쿼리. 실행 중에는 만든 개수를 보여 주려고 2초마다 다시 받는다. */
export function useMockSimulation() {
  return useQuery({
    queryKey: mockSimulationKeys.status(),
    queryFn: ({ signal }) => fetchMockSimulation(signal),
    refetchInterval: (query) =>
      query.state.data?.running === true ? RUNNING_REFETCH_MS : false,
  });
}

/** 목 데이터 생성 시작. 성공하면 응답으로 상태 캐시를 바로 맞춘다. */
export function useStartMockSimulation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startMockSimulation,
    onSuccess: (data) =>
      queryClient.setQueryData(mockSimulationKeys.status(), data),
  });
}

/** 목 데이터 생성 정지. 성공하면 응답으로 상태 캐시를 바로 맞춘다. */
export function useStopMockSimulation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: stopMockSimulation,
    onSuccess: (data) =>
      queryClient.setQueryData(mockSimulationKeys.status(), data),
  });
}
