import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeaderClock from "./HeaderClock";

describe("HeaderClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-18T15:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("KST 현재 시각을 보여 주고 1초마다 바꾼다", () => {
    // given
    render(<HeaderClock />);
    const first = screen.getByText("2026-10-19 (월) 00:00:00");

    // when
    act(() => vi.advanceTimersByTime(1_000));

    // then
    expect(first.textContent).toContain("2026-10-19 (월) 00:00:01");
    expect(first.getAttribute("datetime")).toBe("2026-10-18T15:00:01.000Z");
  });
});
