import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { segmentBars } from "../../lib/connectionTimeline";
import { toEpochMs } from "../../lib/time";
import TimelineBar from "./TimelineBar";

const WINDOW_START = "2026-10-19T10:00:00.000+09:00";
const WINDOW_END = "2026-10-19T11:40:00.000+09:00";
const THIRTY_MINUTES = 30 * 60_000;

/** 100분 창이라 1분이 1%다. 끝난 구간 10:00~11:00, 진행 중 구간 11:00~ */
function renderBar() {
  return render(
    <TimelineBar
      bars={segmentBars({
        window_start: WINDOW_START,
        window_end: WINDOW_END,
        segments: [
          {
            state: "disconnected",
            start: WINDOW_START,
            end: "2026-10-19T11:00:00.000+09:00",
          },
          {
            state: "normal",
            start: "2026-10-19T11:00:00.000+09:00",
            end: null,
          },
        ],
      })}
      tickStepMs={THIRTY_MINUTES}
      startMs={toEpochMs(WINDOW_START)}
      endMs={toEpochMs(WINDOW_END)}
      receivedAtMs={toEpochMs(WINDOW_END)}
    />,
  );
}

function segment(state: string): HTMLElement {
  return screen.getByLabelText(new RegExp(`^${state} · `));
}

function tickLabels(): (string | null)[] {
  return screen.getAllByText(/^\d{2}:\d{2}$/).map((label) => label.textContent);
}

describe("TimelineBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(toEpochMs(WINDOW_END));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("데이터를 받은 직후에는 받은 창 그대로 그린다", () => {
    // given
    // when
    renderBar();

    // then
    expect(segment("정상").style.width).toBe("40%");
    expect(segment("끊김").parentElement?.style.left).toBe("0%");
    expect(tickLabels()).toEqual(["10:00", "10:30", "11:00", "11:30"]);
  });

  it("시간이 지나면 진행 중인 구간만 늘고, 끝난 구간은 폭을 유지한 채 왼쪽으로 밀린다", () => {
    // given
    renderBar();

    // when
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    // then
    expect(Number.parseFloat(segment("정상").style.width)).toBeCloseTo(41);
    expect(segment("끊김").style.width).toBe("60%");
    expect(
      Number.parseFloat(segment("끊김").parentElement?.style.left ?? ""),
    ).toBeCloseTo(-1);
  });

  it("창이 밀리면 왼쪽으로 나간 눈금은 빠지고 오른쪽에 새 눈금이 생긴다", () => {
    // given
    renderBar();

    // when
    act(() => {
      vi.advanceTimersByTime(31 * 60_000);
    });

    // then
    expect(tickLabels()).toEqual(["11:00", "11:30", "12:00"]);
  });
});
