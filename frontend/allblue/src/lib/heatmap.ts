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

/** 히트맵 세로축 요일 순서(월요일부터) */
export const WEEKDAY_LABELS = [
  "월",
  "화",
  "수",
  "목",
  "금",
  "토",
  "일",
] as const;

/** 요일별로 합친 히트맵 한 줄 */
export type WeekdayHeatmapRow = {
  /** `WEEKDAY_LABELS` 중 하나 */
  weekday: (typeof WEEKDAY_LABELS)[number];
  /** 시간대(0~23시)별 합. 그 요일·시간대가 기간 안에서 한 번도 지나지 않았으면 null */
  counts: (number | null)[];
};

/**
 * `"yyyy-MM-dd"` 날짜의 요일 위치(월요일 0 ~ 일요일 6).
 * 날짜만 있는 문자열은 시간대 영향 없이 UTC 기준 달력으로 계산한다.
 */
function weekdayIndex(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return null;
  }
  const [, year, month, day] = match;
  const sundayFirst = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  ).getUTCDay();
  return (sundayFirst + 6) % 7;
}

/**
 * 날짜별 히트맵을 요일 × 시간대로 합친다. 30일이어도 7줄이라 세로로 길어지지 않는다.
 * 같은 요일·시간대의 값을 더하고, 지나지 않은 시간(null)은 빼고 더한다. 모두 null이면 null로 둔다.
 */
export function heatmapByWeekday(
  rows: { date: string; counts: (number | null)[] }[],
): WeekdayHeatmapRow[] {
  const result: WeekdayHeatmapRow[] = WEEKDAY_LABELS.map((weekday) => ({
    weekday,
    counts: Array.from({ length: 24 }, () => null),
  }));
  for (const row of rows) {
    const index = weekdayIndex(row.date);
    const target = index === null ? undefined : result[index];
    if (!target) {
      continue;
    }
    row.counts.forEach((count, hour) => {
      if (count !== null && hour < 24) {
        target.counts[hour] = (target.counts[hour] ?? 0) + count;
      }
    });
  }
  return result;
}
