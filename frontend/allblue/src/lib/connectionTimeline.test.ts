import { describe, expect, it } from "vitest";
import type { ConnectionTimelineResponse } from "../api/connections";
import {
  connectionRuns,
  segmentBars,
  tickPercent,
  timeTicks,
} from "./connectionTimeline";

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

describe("tickPercent", () => {
  it("첫 눈금은 0%, 마지막 눈금은 100%, 사이는 같은 간격이다", () => {
    // given
    // when
    // then
    expect(tickPercent(0, 7)).toBe(0);
    expect(tickPercent(3, 7)).toBe(50);
    expect(tickPercent(6, 7)).toBe(100);
  });
});
