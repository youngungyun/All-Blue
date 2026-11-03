import { describe, expect, it } from "vitest";
import { heatLevel, heatmapByWeekday, heatMax } from "./heatmap";

describe("heatLevel", () => {
  it("0건은 0단계, 나머지는 최댓값을 4등분해 1~4단계로 나눈다", () => {
    // given
    const max = 8;

    // when
    const levels = [0, 1, 2, 3, 5, 8].map((count) => heatLevel(count, max));

    // then
    expect(levels).toEqual([0, 1, 1, 2, 3, 4]);
  });

  it("아직 지나지 않은 시간대는 null, 최댓값이 0이면 0단계다", () => {
    // given
    // when
    // then
    expect(heatLevel(null, 8)).toBeNull();
    expect(heatLevel(0, 0)).toBe(0);
  });
});

describe("heatMax", () => {
  it("null을 건너뛰고 가장 큰 수를 찾는다", () => {
    // given
    const rows = [{ counts: [0, 3, null] }, { counts: [5, null, 1] }];

    // when
    const max = heatMax(rows);

    // then
    expect(max).toBe(5);
    expect(heatMax([])).toBe(0);
  });
});

describe("heatmapByWeekday", () => {
  it("같은 요일·시간대를 더하고 지나지 않은 시간은 빼고 더한다", () => {
    // given
    // 2026-10-19와 10-26은 월요일, 10-25는 일요일이다.
    const hours = (values: Record<number, number | null>) =>
      Array.from({ length: 24 }, (_, hour) =>
        hour in values ? (values[hour] ?? null) : 0,
      );
    const rows = [
      { date: "2026-10-19", counts: hours({ 9: 3 }) },
      { date: "2026-10-25", counts: hours({ 9: 1 }) },
      { date: "2026-10-26", counts: hours({ 9: 2, 23: null }) },
    ];

    // when
    const weekdays = heatmapByWeekday(rows);

    // then
    expect(weekdays.map((row) => row.weekday)).toEqual([
      "월",
      "화",
      "수",
      "목",
      "금",
      "토",
      "일",
    ]);
    expect(weekdays[0]?.counts[9]).toBe(5);
    // 10-26 23시는 지나지 않았지만 10-19 23시(0건)가 있어 0이다.
    expect(weekdays[0]?.counts[23]).toBe(0);
    expect(weekdays[6]?.counts[9]).toBe(1);
    // 기간 안에 화요일이 없으면 모두 null이다.
    expect(weekdays[1]?.counts.every((count) => count === null)).toBe(true);
  });
});
