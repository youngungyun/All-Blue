import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../../test/render";
import DashboardPage from "./DashboardPage";

describe("DashboardPage", () => {
  it("좁은 화면 순서대로 카메라, 로봇 상태, 수거 요약 카드를 둔다", async () => {
    // given
    // when
    renderWithProviders(<DashboardPage />);

    // then
    expect(await screen.findByRole("table")).toBeDefined();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["카메라 실시간 스트리밍", "현재 로봇 상태", "수거 요약"]);
  });
});
