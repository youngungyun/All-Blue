import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useToastStore } from "../../stores/toastStore";
import { renderRoutes } from "../../test/render";
import ToastHost from "./ToastHost";

function renderHost() {
  renderRoutes([
    { path: "/", element: <ToastHost /> },
    { path: "/stats", element: <p>통계 화면</p> },
  ]);
}

describe("ToastHost", () => {
  it("store에 들어온 알림의 제목과 설명을 보여 준다", async () => {
    // given
    renderHost();

    // when
    act(() =>
      useToastStore.getState().show({
        title: "새 수거 · 성게",
        description: "10:31:42 · 수거 목록과 요약이 갱신되었습니다",
        action: { label: "기록 보기", to: "/stats" },
      }),
    );

    // then
    expect(await screen.findByText("새 수거 · 성게")).toBeDefined();
    expect(
      screen.getByText("10:31:42 · 수거 목록과 요약이 갱신되었습니다"),
    ).toBeDefined();
  });

  it("기록 보기를 누르면 통계 화면으로 이동한다", async () => {
    // given
    const user = userEvent.setup();
    renderHost();
    act(() =>
      useToastStore.getState().show({
        title: "새 수거 · 성게",
        description: "10:31:42 · 수거 목록과 요약이 갱신되었습니다",
        action: { label: "기록 보기", to: "/stats" },
      }),
    );

    // when
    await user.click(await screen.findByRole("link", { name: "기록 보기" }));

    // then
    expect(await screen.findByText("통계 화면")).toBeDefined();
  });
});
