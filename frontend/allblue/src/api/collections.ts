import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";

/**
 * 수거 종.
 *
 * @see docs/communication_spec.md "3-4. 수거 기록 목록"
 */
export type Species = "starfish" | "sea_urchin";

/** 기간 하나의 종별 수거 수 */
export type SpeciesCount = {
  starfish: number;
  sea_urchin: number;
  total: number;
};

/**
 * `GET /api/collections/summary` 응답.
 *
 * @see docs/communication_spec.md "3-3. 수거 요약"
 */
export type CollectionSummaryResponse = {
  /** 오늘(KST 00:00부터) */
  today: SpeciesCount;
  /** 이번 주(KST 월요일 00:00부터) */
  this_week: SpeciesCount;
};

/**
 * 수거 기록 쿼리 key 팩토리. 요약·목록·상세·추이·히트맵이 모두 `all` 아래에 있어서
 * SSE `collection` 이벤트가 오면 `all` 하나로 무효화한다.
 */
export const collectionKeys = {
  all: ["collections"] as const,
  summary: () => [...collectionKeys.all, "summary"] as const,
};

/**
 * 오늘·이번 주 수거 요약을 가져온다.
 *
 * @throws {ApiError} 응답이 2xx가 아닐 때
 */
export function fetchCollectionSummary(
  signal?: AbortSignal,
): Promise<CollectionSummaryResponse> {
  return apiGet<CollectionSummaryResponse>("/api/collections/summary", signal);
}

/** 수거 요약 쿼리. 새 수거는 SSE `collection` 이벤트의 무효화로 다시 받는다. */
export function useCollectionSummary() {
  return useQuery({
    queryKey: collectionKeys.summary(),
    queryFn: ({ signal }) => fetchCollectionSummary(signal),
  });
}
