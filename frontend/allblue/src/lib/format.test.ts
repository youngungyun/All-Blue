import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatDegrees,
  formatDepth,
  formatDuration,
  formatDurationTwoUnits,
  formatRatioPercent,
} from "./format";

describe("formatRatioPercent", () => {
  it("0~1 비율을 백분율 숫자 소수 1자리로 표시한다", () => {
    // given
    // when
    // then
    expect(formatRatioPercent(0.9954)).toBe("99.5");
    expect(formatRatioPercent(1)).toBe("100.0");
    expect(formatRatioPercent(0)).toBe("0.0");
  });

  it("null이거나 숫자가 아니면 -를 돌려준다", () => {
    // given
    // when
    // then
    expect(formatRatioPercent(null)).toBe("-");
    expect(formatRatioPercent(Number.NaN)).toBe("-");
  });
});

describe("formatCount", () => {
  it("천 단위마다 쉼표를 넣는다", () => {
    // given
    // when
    // then
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1234)).toBe("1,234");
  });
});

describe("formatDepth", () => {
  it("수심을 소수 1자리와 단위로 표시하고, null이면 -를 돌려준다", () => {
    // given
    // when
    // then
    expect(formatDepth(12.44)).toBe("12.4 m");
    expect(formatDepth(0)).toBe("0.0 m");
    expect(formatDepth(null)).toBe("-");
    expect(formatDepth(Number.NaN)).toBe("-");
  });
});

describe("formatDegrees", () => {
  it("각도를 소수 1자리로 표시하고 -0.0은 0.0으로 바꾼다", () => {
    // given
    // when
    // then
    expect(formatDegrees(3.24)).toBe("3.2°");
    expect(formatDegrees(-7.06)).toBe("-7.1°");
    expect(formatDegrees(-0.01)).toBe("0.0°");
    expect(formatDegrees(null)).toBe("-");
  });
});

describe("formatDuration", () => {
  it("1분 미만은 초, 1시간 미만은 분, 그 이상은 시간과 분으로 쓴다", () => {
    // given
    const values = [0, 12_000, 2_580_000, 3_600_000, 6_840_000];

    // when
    const texts = values.map(formatDuration);

    // then
    expect(texts).toEqual(["0초", "12초", "43분", "1시간", "1시간 54분"]);
  });

  it("음수나 숫자가 아니면 -를 보여 준다", () => {
    // given
    // when
    // then
    expect(formatDuration(-1)).toBe("-");
    expect(formatDuration(Number.NaN)).toBe("-");
  });
});

describe("formatDurationTwoUnits", () => {
  it("초, 분과 초, 시간과 분으로 최대 2개 단위까지 쓴다", () => {
    // given
    const values = [0, 12_000, 2_592_000, 6_849_000];

    // when
    const texts = values.map(formatDurationTwoUnits);

    // then
    expect(texts).toEqual(["0초", "12초", "43분 12초", "1시간 54분"]);
  });

  it("뒤 단위가 0이면 뺀다", () => {
    // given
    // when
    // then
    expect(formatDurationTwoUnits(120_000)).toBe("2분");
    expect(formatDurationTwoUnits(3_600_000)).toBe("1시간");
  });

  it("음수나 숫자가 아니면 -를 보여 준다", () => {
    // given
    // when
    // then
    expect(formatDurationTwoUnits(-1)).toBe("-");
    expect(formatDurationTwoUnits(Number.NaN)).toBe("-");
  });
});
