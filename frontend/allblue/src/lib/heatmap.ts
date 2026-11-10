import type { CollectionHeatmapResponse } from "../api/collections";
import { formatMonthDay } from "./time";

/** 히트맵 칸 색 단계. `index.css`의 `heat-0`~`heat-4`와 같다. `null`은 아직 지나지 않은 시간대 */
export type HeatLevel = 0 | 1 | 2 | 3 | 4 | null;

/** 색 단계 → 칸 배경 클래스. 아직 지나지 않은 시간대(`null`)는 점선 빈칸이라 여기에 없다. */
export const HEAT_LEVEL_CLASS: Record<Exclude<HeatLevel, null>, string> = {
  0: "bg-heat-0",
  1: "bg-heat-1",
  2: "bg-heat-2",
  3: "bg-heat-3",
  4: "bg-heat-4",
};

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

/** 히트맵 전체의 수거 수 합계. 지나지 않은 시간대(null)는 0으로 친다. */
export function heatTotal(rows: { counts: (number | null)[] }[]): number {
  return rows.reduce(
    (total, row) =>
      row.counts.reduce<number>((sum, count) => sum + (count ?? 0), total),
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

/** 히트맵 표 한 줄. 7일은 날짜, 30일은 요일 */
export type HeatmapRow = {
  /** 행 머리글 */
  label: string;
  /** 칸 설명 앞에 붙는 이름. 예: `"10-15"`, `"월요일"` */
  name: string;
  /** 시간대(0~23시)별 수거 수. 아직 지나지 않은 시간대는 null */
  counts: (number | null)[];
};

/**
 * 히트맵 응답을 표의 줄로 바꾼다. 7일은 날짜별로, 30일은 세로로 길어지지 않게 요일별(월~일)로 합친다.
 */
export function heatmapRows(heatmap: CollectionHeatmapResponse): HeatmapRow[] {
  if (heatmap.range === "30d") {
    return heatmapByWeekday(heatmap.rows).map((row) => ({
      label: row.weekday,
      name: `${row.weekday}요일`,
      counts: row.counts,
    }));
  }
  return heatmap.rows.map((row) => ({
    label: formatMonthDay(row.date),
    name: formatMonthDay(row.date),
    counts: row.counts,
  }));
}

/** 히트맵 칸 툴팁의 두 줄 */
export type HeatmapCellTooltip = {
  /** 칸의 날짜(요일)와 시간대. 예: `"10-15 9시"` */
  time: string;
  /** 수거 수. 예: `"4건"`, `"아직 지나지 않음"` */
  value: string;
};

/**
 * 칸 하나의 툴팁. 시간대와 수거 수를 다른 줄에 쓴다.
 *
 * @param rowName 줄 이름(`HeatmapRow.name`)
 * @param hour 시간대(0~23시)
 * @param count 그 칸의 수거 수. null이면 아직 지나지 않은 시간대
 * @param summed 여러 날을 합친 값인지(30일 요일별)
 */
export function heatmapCellTooltip(
  rowName: string,
  hour: number,
  count: number | null,
  summed: boolean,
): HeatmapCellTooltip {
  const time = `${rowName} ${hour}시`;
  if (count === null) {
    return { time, value: "아직 지나지 않음" };
  }
  return { time, value: summed ? `${count}건 (최근 30일 합계)` : `${count}건` };
}

/**
 * 칸 하나의 한 줄 설명. 칸 버튼의 이름(`aria-label`)에 쓴다.
 *
 * @param rowName 줄 이름(`HeatmapRow.name`)
 * @param hour 시간대(0~23시)
 * @param count 그 칸의 수거 수. null이면 아직 지나지 않은 시간대
 * @param summed 여러 날을 합친 값인지(30일 요일별)
 */
export function heatmapCellTitle(
  rowName: string,
  hour: number,
  count: number | null,
  summed: boolean,
): string {
  const { time, value } = heatmapCellTooltip(rowName, hour, count, summed);
  return `${time} · ${value}`;
}

/** 칸 하나를 스크린 리더가 읽을 글자. 칸 머리글(날짜·시간)은 표 구조가 알려 주므로 수 만 쓴다. */
export function heatmapCellText(count: number | null, summed: boolean): string {
  if (count === null) {
    return "아직 지나지 않음";
  }
  return summed ? `${count}건, 최근 30일 합계` : `${count}건`;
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
