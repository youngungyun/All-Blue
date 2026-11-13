import { describe, expect, it } from "vitest";
import type { ConnectionTimelineResponse } from "../api/connections";
import {
  alignedTicks,
  connectionRuns,
  segmentBars,
  timePercent,
  timeTicks,
} from "./connectionTimeline";
import { formatKstHourMinuteOfMs } from "./time";

/** 10:00 ~ 14:00(4시간) 창 */
function timeline(
  segments: ConnectionTimelineResponse["segments"],
): ConnectionTimelineResponse {
  return {
    window_start: "2026-10-19T10:00:00.000+09:00",
    window_end: "2026-10-19T14:00:00.000+09:00",
    segments,
  };
}

describe("segmentBars", () => {
  it("구간을 창 대비 백분율로 바꾸고, 진행 중인 구간은 창 끝까지 그린다", () => {
    // given
    const data = timeline([
      {
        state: "normal",
        start: "2026-10-19T10:00:00.000+09:00",
        end: "2026-10-19T11:00:00.000+09:00",
      },
      { state: "delayed", start: "2026-10-19T11:00:00.000+09:00", end: null },
    ]);

    // when
    const bars = segmentBars(data);

    // then
    expect(
      bars.map((bar) => [bar.state, bar.leftPercent, bar.widthPercent]),
    ).toEqual([
      ["normal", 0, 25],
      ["delayed", 25, 75],
    ]);
    expect(bars[1]?.end).toBe("2026-10-19T14:00:00.000+09:00");
    expect(bars.map((bar) => [bar.ongoing, bar.durationMs])).toEqual([
      [false, 60 * 60_000],
      [true, 3 * 60 * 60_000],
    ]);
  });

  it("창 밖으로 나간 부분은 잘라 내고 폭이 0인 구간은 뺀다", () => {
    // given
    const data = timeline([
      {
        state: "unknown",
        start: "2026-10-19T08:00:00.000+09:00",
        end: "2026-10-19T12:00:00.000+09:00",
      },
      {
        state: "normal",
        start: "2026-10-19T12:00:00.000+09:00",
        end: "2026-10-19T12:00:00.000+09:00",
      },
    ]);

    // when
    const bars = segmentBars(data);

    // then
    expect(
      bars.map((bar) => [bar.state, bar.leftPercent, bar.widthPercent]),
    ).toEqual([["unknown", 0, 50]]);
  });

  it("방금 시작해 폭이 0인 진행 중 구간은 남긴다", () => {
    // given
    const data = timeline([
      { state: "normal", start: "2026-10-19T14:00:00.000+09:00", end: null },
    ]);

    // when
    const bars = segmentBars(data);

    // then
    expect(
      bars.map((bar) => [bar.ongoing, bar.leftPercent, bar.widthPercent]),
    ).toEqual([[true, 100, 0]]);
  });
});

describe("connectionRuns", () => {
  it("같은 상태가 연달아 온 구간을 합쳐 최신순으로, 이어진 시간과 함께 돌려준다", () => {
    // given
    const data = timeline([
      {
        state: "normal",
        start: "2026-10-19T10:00:00.000+09:00",
        end: "2026-10-19T11:00:00.000+09:00",
      },
      {
        state: "normal",
        start: "2026-10-19T11:00:00.000+09:00",
        end: "2026-10-19T12:00:00.000+09:00",
      },
      {
        state: "disconnected",
        start: "2026-10-19T12:00:00.000+09:00",
        end: "2026-10-19T12:43:00.000+09:00",
      },
      { state: "normal", start: "2026-10-19T12:43:00.000+09:00", end: null },
    ]);

    // when
    const runs = connectionRuns(data);

    // then
    expect(runs).toEqual([
      {
        state: "normal",
        start: "2026-10-19T12:43:00.000+09:00",
        end: null,
        // 진행 중이면 창 끝(14:00)까지
        durationMs: 77 * 60_000,
      },
      {
        state: "disconnected",
        start: "2026-10-19T12:00:00.000+09:00",
        end: "2026-10-19T12:43:00.000+09:00",
        durationMs: 43 * 60_000,
      },
      {
        state: "normal",
        start: "2026-10-19T10:00:00.000+09:00",
        end: "2026-10-19T12:00:00.000+09:00",
        durationMs: 2 * 3_600_000,
      },
    ]);
  });

  it("구간이 없으면 빈 배열이다", () => {
    // given
    // when
    // then
    expect(connectionRuns(timeline([]))).toEqual([]);
  });
});

describe("timeTicks", () => {
  it("양 끝을 포함해 같은 간격으로 나눈다", () => {
    // given
    // when
    // then
    expect(timeTicks(0, 100, 5)).toEqual([0, 25, 50, 75, 100]);
  });
});

describe("timePercent", () => {
  it("시작은 0%, 끝은 100%, 사이는 시간 비율이다", () => {
    // given
    // when
    // then
    expect(timePercent(100, 100, 300)).toBe(0);
    expect(timePercent(150, 100, 300)).toBe(25);
    expect(timePercent(300, 100, 300)).toBe(100);
  });

  it("구간 길이가 0이면 0을 돌려준다", () => {
    // given
    // when
    // then
    expect(timePercent(100, 100, 100)).toBe(0);
  });
});

describe("alignedTicks", () => {
  const MINUTE = 60_000;

  it("초가 있는 구간에서도 KST 정분에만 눈금을 찍는다", () => {
    // given
    const start = Date.parse("2026-11-06T04:10:22.904+09:00");
    const end = Date.parse("2026-11-06T04:40:22.904+09:00");

    // when
    const ticks = alignedTicks(start, end, 10 * MINUTE);

    // then
    expect(ticks.map(formatKstHourMinuteOfMs)).toEqual([
      "04:20",
      "04:30",
      "04:40",
    ]);
    expect(ticks.every((tick) => tick % (10 * MINUTE) === 0)).toBe(true);
  });

  it("1시간 간격은 KST 정시에 찍는다", () => {
    // given
    const start = Date.parse("2026-11-06T04:10:22.904+09:00");
    const end = Date.parse("2026-11-06T10:10:22.904+09:00");

    // when
    const ticks = alignedTicks(start, end, 60 * MINUTE);

    // then
    expect(ticks.map(formatKstHourMinuteOfMs)).toEqual([
      "05:00",
      "06:00",
      "07:00",
      "08:00",
      "09:00",
      "10:00",
    ]);
  });

  it("구간 양 끝이 딱 떨어지면 양 끝도 포함한다", () => {
    // given
    const start = Date.parse("2026-11-06T04:00:00.000+09:00");
    const end = Date.parse("2026-11-06T04:02:00.000+09:00");

    // when
    const ticks = alignedTicks(start, end, MINUTE);

    // then
    expect(ticks).toEqual([start, start + MINUTE, end]);
  });
});
