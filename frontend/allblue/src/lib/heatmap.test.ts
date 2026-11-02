import { describe, expect, it } from "vitest";
import { heatLevel, heatMax } from "./heatmap";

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
