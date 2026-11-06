import { describe, expect, it } from "vitest";
import { sumSpeciesCounts } from "./collections";

describe("sumSpeciesCounts", () => {
  it("날짜별 종별 수거 수를 종마다 더한다", () => {
    // given
    const days = [
      { starfish: 3, sea_urchin: 1, total: 4 },
      { starfish: 0, sea_urchin: 5, total: 5 },
      { starfish: 2, sea_urchin: 2, total: 4 },
    ];

    // when
    const totals = sumSpeciesCounts(days);

    // then
    expect(totals).toEqual({ starfish: 5, sea_urchin: 8, total: 13 });
  });

  it("기록이 없으면 모두 0이다", () => {
    // given
    // when
    // then
    expect(sumSpeciesCounts([])).toEqual({
      starfish: 0,
      sea_urchin: 0,
      total: 0,
    });
  });
});
