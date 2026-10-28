import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import ErrorState from "./ErrorState";

describe("ErrorState", () => {
  it("ApiError의 상태, 제목, 설명을 보여 준다", () => {
    // given
    const error = new ApiError({
      status: 503,
      title: "Service Unavailable",
      detail: "잠시 후 다시 시도하세요.",
    });

    // when
    render(<ErrorState error={error} />);

    // then
    expect(screen.getByRole("alert").textContent).toContain(
      "HTTP 503 · Service Unavailable · 잠시 후 다시 시도하세요.",
    );
  });

  it("일반 오류는 메시지를 보여 준다", () => {
    // given
    const error = new TypeError("Failed to fetch");

    // when
    render(<ErrorState error={error} />);

    // then
    expect(screen.getByRole("alert").textContent).toContain("Failed to fetch");
  });

  it("다시 시도 버튼을 누르면 onRetry를 호출한다", async () => {
    // given
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorState error={new Error("실패")} onRetry={onRetry} />);

    // when
    await user.click(screen.getByRole("button", { name: "다시 시도" }));

    // then
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("onRetry가 없으면 다시 시도 버튼을 보여 주지 않는다", () => {
    // given
    const error = new Error("실패");

    // when
    render(<ErrorState error={error} />);

    // then
    expect(screen.queryByRole("button")).toBeNull();
  });
});
