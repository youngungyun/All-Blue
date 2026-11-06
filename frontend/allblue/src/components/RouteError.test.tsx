import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lazy } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRoutes } from "../test/render";
import RouteError from "./RouteError";

function Broken(): never {
  throw new Error("렌더 실패");
}

describe("RouteError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("화면에서 오류가 나면 오류 메시지 없이 안내와 메인 이동 링크를 보여 준다", async () => {
    // given
    // React가 잡힌 렌더 오류를 콘솔에 찍어서 출력이 지저분해지지 않게 막는다.
    vi.spyOn(console, "error").mockImplementation(() => {});

    // when
    renderRoutes([
      { path: "/", element: <Broken />, errorElement: <RouteError /> },
    ]);

    // then
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("화면을 표시하지 못했습니다");
    expect(alert.textContent).not.toContain("렌더 실패");
    expect(screen.getByRole("link", { name: "메인으로 이동" })).toBeDefined();
  });

  it("loader가 응답을 던져도 상태 코드를 보여 주지 않는다", async () => {
    // given
    vi.spyOn(console, "error").mockImplementation(() => {});

    // when
    renderRoutes([
      {
        path: "/",
        loader: () => {
          throw new Response(null, { status: 404, statusText: "Not Found" });
        },
        element: <p>도달하지 않음</p>,
        errorElement: <RouteError />,
      },
    ]);

    // then
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("화면을 표시하지 못했습니다");
    expect(alert.textContent).not.toContain("404");
  });

  it("화면 코드를 불러오지 못하면 오류 내용 없이 새로고침 버튼을 보여 주고, 누르면 새로고침한다", async () => {
    // given
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const onReload = vi.fn();
    const MissingChunk = lazy(() =>
      Promise.reject<{ default: () => null }>(new Error("청크 없음")),
    );
    renderRoutes([
      {
        path: "/",
        element: <MissingChunk />,
        errorElement: <RouteError onReload={onReload} />,
      },
    ]);
    const alert = await screen.findByRole("alert");

    // when
    await user.click(screen.getByRole("button", { name: "새로고침" }));

    // then
    expect(alert.textContent).not.toContain("청크 없음");
    expect(onReload).toHaveBeenCalledOnce();
  });
});
