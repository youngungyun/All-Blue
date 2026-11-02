/** 히트맵 칸 색 단계. `index.css`의 `heat-0`~`heat-4`와 같다. `null`은 아직 지나지 않은 시간대 */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | null;

/**
 * 수거 수를 색 단계로 바꾼다. 0건은 0단계, 나머지는 기간 최댓값을 4등분해 1~4단계로 나눈다.
 *
 * @param count 그 시간대 수거 수. null이면 아직 지나지 않은 시간대
 * @param max 기간 전체의 최댓값
 * @returns 아직 지나지 않은 시간대면 null
 */
export function heatLevel(count: number | null, max: number): HeatLevel {
  if (count === null) {
    return null;
  }
  if (count <= 0 || max <= 0) {
    return 0;
  }
  const level = Math.ceil((count / max) * 4);
  return Math.min(Math.max(level, 1), 4) as 1 | 2 | 3 | 4;
}

/** 히트맵 전체에서 가장 큰 수거 수. 값이 없으면 0 */
export function heatMax(rows: { counts: (number | null)[] }[]): number {
  return rows.reduce(
    (max, row) =>
      row.counts.reduce<number>(
        (rowMax, count) => Math.max(rowMax, count ?? 0),
        max,
      ),
    0,
  );
}
