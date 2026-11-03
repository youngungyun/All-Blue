import { screen } from "@testing-library/react";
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

  it("화면에서 오류가 나면 오류 메시지를 보여 준다", async () => {
    // given
    // React가 잡힌 렌더 오류를 콘솔에 찍어서 출력이 지저분해지지 않게 막는다.
    vi.spyOn(console, "error").mockImplementation(() => {});

    // when
    renderRoutes([
      { path: "/", element: <Broken />, errorElement: <RouteError /> },
    ]);

    // then
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("렌더 실패");
    expect(screen.getByRole("link", { name: "메인으로 이동" })).toBeDefined();
  });

  it("loader가 응답을 던지면 상태 코드를 보여 준다", async () => {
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
    expect(alert.textContent).toContain("HTTP 404 Not Found");
  });
});
