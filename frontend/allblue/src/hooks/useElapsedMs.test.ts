import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useElapsedMs } from "./useElapsedMs";

describe("useElapsedMs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-06T10:00:00.000+09:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("받은 값에서 시작해 1초마다 늘어난다", () => {
    // given
    const receivedAt = Date.now();
    const { result } = renderHook(() => useElapsedMs(5_000, receivedAt));
    const first = result.current;

    // when
    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    // then
    expect(first).toBe(5_000);
    expect(result.current).toBe(8_000);
  });

  it("늦게 나타난 표시도 먼저 나타난 표시와 같은 값을 보여 준다", () => {
    // given
    const receivedAt = Date.now();
    const list = renderHook(() => useElapsedMs(5_000, receivedAt));
    act(() => {
      vi.advanceTimersByTime(4_000);
    });

    // when
    const dialog = renderHook(() => useElapsedMs(5_000, receivedAt));
    const atOpen = dialog.result.current;
    act(() => {
      vi.advanceTimersByTime(2_000);
    });

    // then
    expect(atOpen).toBe(9_000);
    expect(dialog.result.current).toBe(11_000);
    expect(list.result.current).toBe(dialog.result.current);
  });

  it("새 데이터를 받으면 그 값에서 다시 센다", () => {
    // given
    const { result, rerender } = renderHook(
      ({ base, at }) => useElapsedMs(base, at),
      { initialProps: { base: 5_000, at: Date.now() } },
    );
    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    // when
    rerender({ base: 60_000, at: Date.now() });
    const afterChange = result.current;
    act(() => {
      vi.advanceTimersByTime(2_000);
    });

    // then
    expect(afterChange).toBe(60_000);
    expect(result.current).toBe(62_000);
  });
});
