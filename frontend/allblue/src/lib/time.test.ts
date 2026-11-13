import { describe, expect, it } from "vitest";
import {
  formatAgo,
  formatAgoOfMs,
  formatKstClock,
  formatKstDate,
  formatKstDateTime,
  formatKstHourMinuteOfMs,
  formatKstMonthDayTime,
  formatKstMonthDayTimeOfMs,
  formatKstSeconds,
  formatKstTime,
  formatKstTimeOfMs,
  formatMonthDay,
  kstDateToDate,
  kstDateDaysAgo,
  kstDayBounds,
  kstToday,
  toEpochMs,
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

describe("formatAgo", () => {
  const now = Date.parse("2026-10-19T09:35:10.000+09:00");

  it("지난 시간을 초·분 단위로 표시한다", () => {
    // given
    // when
    // then
    expect(formatAgo("2026-10-19T09:35:07.400+09:00", now)).toBe("2초 전");
    expect(formatAgo("2026-10-19T09:33:00.000+09:00", now)).toBe("2분 전");
  });

  it("1초 미만이거나 시계가 어긋나 미래 시각이면 방금으로 본다", () => {
    // given
    // when
    // then
    expect(formatAgo("2026-10-19T09:35:09.500+09:00", now)).toBe("방금");
    expect(formatAgo("2026-10-19T09:35:12.000+09:00", now)).toBe("방금");
  });

  it("해석할 수 없으면 -를 돌려준다", () => {
    // given
    // when
    // then
    expect(formatAgo("not-a-date", now)).toBe("-");
  });
});

describe("formatKstSeconds", () => {
  it("KST 기준 초까지 표시한다", () => {
    // given
    // when
    // then
    expect(formatKstSeconds("2026-10-18T15:00:00.000Z")).toBe(
      "2026-10-19 00:00:00",
    );
    expect(formatKstSeconds("not-a-date")).toBe("-");
  });
});

describe("formatMonthDay", () => {
  it("날짜를 월-일로 줄이고 형식이 다르면 그대로 둔다", () => {
    // given
    // when
    // then
    expect(formatMonthDay("2026-10-05")).toBe("10-05");
    expect(formatMonthDay("어제")).toBe("어제");
  });
});

describe("kstDayBounds", () => {
  it("그날 KST 0시부터 23:59:59.999까지를 돌려준다", () => {
    // given
    // when
    const bounds = kstDayBounds("2026-10-19");

    // then
    expect(bounds).toEqual({
      start: "2026-10-19T00:00:00.000+09:00",
      end: "2026-10-19T23:59:59.999+09:00",
    });
  });
});

describe("kstDateToDate", () => {
  it("KST 자정을 가리키는 Date로 바꾸고, 형식이 틀리면 undefined다", () => {
    // given
    // when
    // then
    expect(kstDateToDate("2026-10-19")?.toISOString()).toBe(
      "2026-10-18T15:00:00.000Z",
    );
    expect(kstDateToDate("2026/10/19")).toBeUndefined();
  });
});

describe("formatKstMonthDayTime", () => {
  it("UTC 시각도 KST 날짜와 시각으로 보여 준다", () => {
    // given
    const iso = "2026-10-18T15:13:03.000Z";

    // when
    // then
    expect(formatKstMonthDayTime(iso)).toBe("10-19 00:13:03");
    expect(formatKstMonthDayTime("잘못된 값")).toBe("-");
  });
});

describe("formatKstTimeOfMs / formatKstHourMinuteOfMs", () => {
  it("에포크 밀리초를 KST 시각으로 보여 준다", () => {
    // given
    const ms = Date.parse("2026-10-19T10:07:15.000+09:00");

    // when
    // then
    expect(formatKstTimeOfMs(ms)).toBe("10:07:15");
    expect(formatKstHourMinuteOfMs(ms)).toBe("10:07");
    expect(formatKstMonthDayTimeOfMs(ms)).toBe("10-19 10:07:15");
  });

  it("해석할 수 없는 값이면 -를 돌려준다", () => {
    // given
    // when
    // then
    expect(formatKstTimeOfMs(Number.NaN)).toBe("-");
    expect(formatKstHourMinuteOfMs(Number.NaN)).toBe("-");
    expect(formatKstMonthDayTimeOfMs(Number.NaN)).toBe("-");
  });
});

describe("toEpochMs", () => {
  it("오프셋이 있는 ISO 시각을 에포크 밀리초로 바꾼다", () => {
    // given
    const iso = "2026-10-19T09:35:00.000+09:00";

    // when
    const ms = toEpochMs(iso);

    // then
    expect(ms).toBe(Date.parse("2026-10-19T00:35:00.000Z"));
  });

  it("해석할 수 없으면 NaN을 돌려준다", () => {
    // given
    // when
    // then
    expect(toEpochMs("not-a-date")).toBeNaN();
  });
});

describe("formatAgoOfMs", () => {
  const now = Date.parse("2026-10-19T09:35:10.000+09:00");

  it("에포크 밀리초로 지난 시간을 초·분 단위로 표시한다", () => {
    // given
    // when
    // then
    expect(
      formatAgoOfMs(Date.parse("2026-10-19T09:35:07.400+09:00"), now),
    ).toBe("2초 전");
    expect(
      formatAgoOfMs(Date.parse("2026-10-19T09:33:00.000+09:00"), now),
    ).toBe("2분 전");
  });

  it("미래 시각이면 방금, 해석할 수 없으면 -를 돌려준다", () => {
    // given
    // when
    // then
    expect(formatAgoOfMs(now + 2000, now)).toBe("방금");
    expect(formatAgoOfMs(Number.NaN, now)).toBe("-");
  });
});

describe("kstToday", () => {
  it("UTC로는 전날이어도 KST 날짜의 자정을 돌려준다", () => {
    // given
    const now = new Date("2026-10-18T16:30:00.000Z"); // KST 10-19 01:30

    // when
    const today = kstToday(now);

    // then
    expect(today.toISOString()).toBe("2026-10-18T15:00:00.000Z");
  });
});

describe("kstDateDaysAgo", () => {
  it("KST 기준 며칠 전 날짜를 만든다", () => {
    // given
    const now = new Date("2026-10-31T16:30:00.000Z"); // KST 11-01 01:30

    // when
    // then
    expect(kstDateDaysAgo(0, now)).toBe("2026-11-01");
    expect(kstDateDaysAgo(29, now)).toBe("2026-10-03");
  });
});
