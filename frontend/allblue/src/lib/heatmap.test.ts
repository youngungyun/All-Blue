import { describe, expect, it } from "vitest";
import {
  heatLevel,
  heatmapByWeekday,
  heatmapCellText,
  heatmapCellTitle,
  heatmapCellTooltip,
  heatTotal,
  heatmapRows,
  heatMax,
} from "./heatmap";

describe("heatTotal", () => {
  it("모든 칸을 더하고 지나지 않은 시간대는 0으로 친다", () => {
    // given
    const rows = [{ counts: [1, 2, null] }, { counts: [0, null, 4] }];

    // when
    // then
    expect(heatTotal(rows)).toBe(7);
    expect(heatTotal([])).toBe(0);
  });
});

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

describe("heatmapRows", () => {
  const counts = Array.from({ length: 24 }, () => 0);

  it("7일은 날짜별 줄로, 머리글과 이름을 MM-dd로 만든다", () => {
    // given
    const heatmap = {
      range: "7d" as const,
      rows: [{ date: "2026-10-19", counts }],
    };

    // when
    const rows = heatmapRows(heatmap);

    // then
    expect(rows).toEqual([{ label: "10-19", name: "10-19", counts }]);
  });

  it("30일은 요일 7줄로 합치고 이름에 요일을 붙인다", () => {
    // given
    const heatmap = {
      range: "30d" as const,
      rows: [{ date: "2026-10-19", counts }],
    };

    // when
    const rows = heatmapRows(heatmap);

    // then
    expect(rows).toHaveLength(7);
    expect(rows[0]).toMatchObject({ label: "월", name: "월요일" });
  });
});

describe("heatmapCellTitle / heatmapCellText", () => {
  it("값이 있으면 건수를, 합친 값이면 30일 합계라고 적는다", () => {
    // given
    // when
    // then
    expect(heatmapCellTitle("10-19", 9, 3, false)).toBe("10-19 9시 · 3건");
    expect(heatmapCellTitle("월요일", 9, 5, true)).toBe(
      "월요일 9시 · 5건 (최근 30일 합계)",
    );
    expect(heatmapCellText(3, false)).toBe("3건");
    expect(heatmapCellText(5, true)).toBe("5건, 최근 30일 합계");
  });

  it("아직 지나지 않은 시간대(null)는 NaN 없이 안내 문구를 쓴다", () => {
    // given
    // when
    // then
    expect(heatmapCellTitle("10-19", 23, null, false)).toBe(
      "10-19 23시 · 아직 지나지 않음",
    );
    expect(heatmapCellText(null, true)).toBe("아직 지나지 않음");
  });
});

describe("heatmapCellTooltip", () => {
  it("시간대와 수거 수를 따로 돌려준다", () => {
    // given
    // when
    // then
    expect(heatmapCellTooltip("10-19", 9, 3, false)).toEqual({
      time: "10-19 9시",
      value: "3건",
    });
    expect(heatmapCellTooltip("월요일", 9, 5, true)).toEqual({
      time: "월요일 9시",
      value: "5건 (최근 30일 합계)",
    });
    expect(heatmapCellTooltip("10-19", 23, null, false)).toEqual({
      time: "10-19 23시",
      value: "아직 지나지 않음",
    });
  });
});
