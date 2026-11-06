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

  it.each([
    ["/stats", "해양생물 수거 기록"],
    ["/admin", "연결 상태 타임라인"],
  ])(
    "%s 화면 코드를 불러온 뒤 내용을 보여 주고 메뉴는 그대로 둔다",
    async (path, cardTitle) => {
      // given
      renderRoutes(routes, { route: path });

      // when
      // 지연 로딩하는 화면이라 코드를 읽는 시간만큼 기본 대기 시간보다 넉넉히 기다린다.
      const card = await screen.findByRole(
        "heading",
        { level: 2, name: cardTitle },
        { timeout: 10_000 },
      );

      // then
      expect(card).toBeDefined();
      expect(screen.getByRole("navigation", { name: "주 메뉴" })).toBeDefined();
    },
    15_000,
  );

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
