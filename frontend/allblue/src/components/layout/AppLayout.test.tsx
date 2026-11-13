import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderRoutes } from "../../test/render";
import AppLayout from "./AppLayout";

function renderLayoutAt(route: string) {
  return renderRoutes(
    [
      {
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <p>메인 내용</p>,
            handle: { title: "메인" },
          },
          {
            path: "stats",
            element: <p>통계 내용</p>,
            handle: { title: "통계" },
          },
        ],
      },
    ],
    { route },
  );
}

describe("AppLayout", () => {
  it("라우트 제목을 보여 주고 화면을 main 안에 렌더한다", async () => {
    // given
    renderLayoutAt("/stats");

    // when
    const main = await screen.findByRole("main");

    // then
    expect(
      screen.getByRole("heading", { level: 1, name: "통계" }),
    ).toBeDefined();
    expect(within(main).getByText("통계 내용")).toBeDefined();
  });

  it("현재 메뉴 링크에만 aria-current를 붙인다", async () => {
    // given
    renderLayoutAt("/stats");

    // when
    const nav = await screen.findByRole("navigation", { name: "주 메뉴" });

    // then
    const stats = within(nav).getByRole("link", { name: "통계" });
    const main = within(nav).getByRole("link", { name: "메인" });
    expect(stats.getAttribute("aria-current")).toBe("page");
    expect(main.getAttribute("aria-current")).toBeNull();
  });

  it("사이드바를 접어도 링크 이름은 남긴다", async () => {
    // given
    const user = userEvent.setup();
    renderLayoutAt("/");

    // when
    await user.click(await screen.findByRole("button", { name: "메뉴 접기" }));

    // then
    const toggle = screen.getByRole("button", { name: "메뉴 펼치기" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { name: "통계" })).toBeDefined();
    expect(screen.queryByText("통계")).toBeNull();
  });

  it("메뉴 서랍을 열고 Esc로 닫는다", async () => {
    // given
    const user = userEvent.setup();
    renderLayoutAt("/");
    await user.click(await screen.findByRole("button", { name: "메뉴 열기" }));
    expect(screen.getByRole("dialog", { name: "메뉴" })).toBeDefined();

    // when
    await user.keyboard("{Escape}");

    // then
    expect(screen.queryByRole("dialog", { name: "메뉴" })).toBeNull();
  });

  it("다른 화면으로 이동하면 메뉴 서랍을 닫는다", async () => {
    // given
    const user = userEvent.setup();
    renderLayoutAt("/");
    await user.click(await screen.findByRole("button", { name: "메뉴 열기" }));
    const drawer = screen.getByRole("dialog", { name: "메뉴" });

    // when
    await user.click(within(drawer).getByRole("link", { name: "통계" }));

    // then
    expect(screen.queryByRole("dialog", { name: "메뉴" })).toBeNull();
    expect(
      screen.getByRole("heading", { level: 1, name: "통계" }),
    ).toBeDefined();
  });
});
