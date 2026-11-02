/**
 * 수거 종.
 *
 * @see docs/communication_spec.md "3-4. 수거 기록 목록"
 */
export type Species = "starfish" | "sea_urchin";

/**
 * 수거 기록 쿼리 key 팩토리. 요약·목록·상세·추이·히트맵이 모두 `all` 아래에 있어서
 * SSE `collection` 이벤트가 오면 `all` 하나로 무효화한다.
 */
export const collectionKeys = {
  all: ["collections"] as const,
};
