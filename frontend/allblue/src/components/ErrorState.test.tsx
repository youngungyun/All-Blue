import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ErrorState from "./ErrorState";

describe("ErrorState", () => {
  it("기본 제목을 알림으로 보여 준다", () => {
    // given
    // when
    render(<ErrorState />);

    // then
    expect(screen.getByRole("alert").textContent).toBe("불러오지 못했습니다");
  });

  it("다시 시도 버튼을 누르면 onRetry를 호출한다", async () => {
    // given
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorState onRetry={onRetry} />);

    // when
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    // then
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("onRetry가 없으면 다시 시도 버튼을 보여 주지 않는다", () => {
    // given
    // when
    render(<ErrorState />);

    // then
    expect(screen.queryByRole("button")).toBeNull();
  });
});
