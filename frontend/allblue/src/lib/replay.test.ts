import { describe, expect, it } from "vitest";
import { sampleIndexAt } from "./replay";

describe("sampleIndexAt", () => {
  it("재생 시각 이하인 마지막 샘플을 찾는다", () => {
    // given
    const times = [100, 200, 300];

    // when
    const indexes = [50, 100, 199, 200, 250, 300, 999].map((time) =>
      sampleIndexAt(times, time),
    );

    // then
    expect(indexes).toEqual([0, 0, 0, 1, 1, 2, 2]);
  });

  it("샘플이 없으면 -1이다", () => {
    // given
    // when
    // then
    expect(sampleIndexAt([], 100)).toBe(-1);
  });
});
