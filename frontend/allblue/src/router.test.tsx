import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { routes } from "./router";
import { renderRoutes } from "./test/render";

describe("routes", () => {
  it.each([
    ["/", "메인"],
    ["/stats", "통계"],
    ["/admin", "관리자"],
  ])("%s 경로의 제목을 보여 준다", async (path, title) => {
    // given
    renderRoutes(routes, { route: path });

    // when
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: title,
    });

    // then
    expect(heading).toBeDefined();
  });

  it("없는 경로면 레이아웃 안에 404 화면을 렌더한다", async () => {
    // given
    renderRoutes(routes, { route: "/unknown" });

    // when
    const heading = await screen.findByRole("heading", {
      level: 1,
      name: "페이지를 찾을 수 없음",
    });

    // then
    expect(heading).toBeDefined();
    expect(screen.getByRole("navigation", { name: "주 메뉴" })).toBeDefined();
  });
});
