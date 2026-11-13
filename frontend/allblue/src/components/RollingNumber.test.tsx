import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RollingNumber from "./RollingNumber";

describe("RollingNumber", () => {
  it("처음에는 움직이지 않고 숫자만 보여 준다", () => {
    // given
    // when
    render(<RollingNumber value={1234} />);

    // then
    const number = screen.getByText("1,234");
    expect(number.className).toBe("");
  });

  it("값이 바뀌면 기존 숫자는 빠지고 새 숫자가 올라온다", () => {
    // given
    const view = render(<RollingNumber value={17} />);

    // when
    view.rerender(<RollingNumber value={18} />);

    // then
    const leaving = screen.getByText("17");
    expect(leaving.getAttribute("aria-hidden")).toBe("true");
    expect(leaving.className).toContain("animate-roll-out");
    expect(screen.getByText("18").className).toContain("animate-roll-in");
  });

  it("애니메이션 시간(300ms)이 지나면 기존 숫자를 지운다", () => {
    // given
    vi.useFakeTimers();
    const view = render(<RollingNumber value={17} />);
    view.rerender(<RollingNumber value={18} />);

    // when
    act(() => vi.advanceTimersByTime(300));

    // then
    expect(screen.queryByText("17")).toBeNull();
    expect(view.container.textContent).toBe("18");
    vi.useRealTimers();
  });
});
