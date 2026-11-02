import { describe, expect, it } from "vitest";
import {
  formatKstClock,
  formatKstDate,
  formatKstDateTime,
  formatKstTime,
} from "./time";

describe("formatKstDateTime", () => {
  it("KST 오프셋 시각을 그대로 표시한다", () => {
    // given
    const iso = "2026-10-19T09:35:00.000+09:00";

    // when
    const formatted = formatKstDateTime(iso);

    // then
    expect(formatted).toBe("2026-10-19 09:35:00.000");
  });

  it("KST 자정 전의 UTC 시각을 KST 다음 날짜로 바꾼다", () => {
    // given
    const iso = "2026-10-18T15:00:00.000Z";

    // when
    const formatted = formatKstDateTime(iso);

    // then
    expect(formatted).toBe("2026-10-19 00:00:00.000");
  });

  it("해석할 수 없는 값이면 -를 돌려준다", () => {
    // given
    const iso = "not-a-date";

    // when
    const formatted = formatKstDateTime(iso);

    // then
    expect(formatted).toBe("-");
  });
});

describe("formatKstDate", () => {
  it("KST 날짜를 yyyy-MM-dd로 표시한다", () => {
    // given
    const date = new Date("2026-10-19T09:35:00.000+09:00");

    // when
    const formatted = formatKstDate(date);

    // then
    expect(formatted).toBe("2026-10-19");
  });

  it("KST 자정 전의 UTC 시각을 KST 다음 날짜로 표시한다", () => {
    // given
    const date = new Date("2026-10-18T15:00:00.000Z");

    // when
    const formatted = formatKstDate(date);

    // then
    expect(formatted).toBe("2026-10-19");
  });

  it("유효하지 않은 날짜면 -를 돌려준다", () => {
    // given
    const date = new Date("not-a-date");

    // when
    const formatted = formatKstDate(date);

    // then
    expect(formatted).toBe("-");
  });
});

describe("formatKstTime", () => {
  it("KST 자정 시각을 00:00:00으로 표시한다", () => {
    // given
    const iso = "2026-10-19T00:00:00.000+09:00";

    // when
    const formatted = formatKstTime(iso);

    // then
    expect(formatted).toBe("00:00:00");
  });

  it("해석할 수 없는 값이면 -를 돌려준다", () => {
    // given
    const iso = "not-a-date";

    // when
    const formatted = formatKstTime(iso);

    // then
    expect(formatted).toBe("-");
  });
});

describe("formatKstClock", () => {
  it("KST 자정 전의 UTC 시각을 KST 다음 날짜와 한국어 요일로 표시한다", () => {
    // given
    const date = new Date("2026-10-18T15:00:00.000Z");

    // when
    const formatted = formatKstClock(date);

    // then
    expect(formatted).toBe("2026-10-19 (월) 00:00:00");
  });
});
