import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ApiError, apiGet, apiSend, isApiErrorCode } from "./client";

const baseUrl = import.meta.env.VITE_API_BASE_URL;

describe("apiGet", () => {
  it("성공 응답이면 JSON 본문을 돌려준다", async () => {
    // given
    // 기본 핸들러가 /api/ping에 200을 돌려준다.

    // when
    const data = await apiGet<{ status: string }>("/api/ping");

    // then
    expect(data.status).toBe("ok");
  });

  it("ProblemDetail의 code를 담은 ApiError를 던진다", async () => {
    // given
    server.use(
      http.get(`${baseUrl}/api/ping`, () =>
        HttpResponse.json(
          { title: "Not Found", status: 404, code: "NOT_FOUND" },
          { status: 404 },
        ),
      ),
    );

    // when
    const error = await apiGet("/api/ping").catch((e: unknown) => e);

    // then
    expect(error).toBeInstanceOf(ApiError);
    expect(isApiErrorCode(error, "NOT_FOUND")).toBe(true);
  });

  it("오류 본문이 JSON이 아니면 status만 남긴다", async () => {
    // given
    server.use(
      http.get(
        `${baseUrl}/api/ping`,
        () => new HttpResponse("<html>Bad Gateway</html>", { status: 502 }),
      ),
    );

    // when
    const error = await apiGet("/api/ping").catch((e: unknown) => e);

    // then
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).problem.status).toBe(502);
  });
});

describe("apiSend", () => {
  it("본문을 JSON으로 보낸다", async () => {
    // given
    let received: unknown;
    let contentType: string | null = null;
    server.use(
      http.patch(`${baseUrl}/api/test`, async ({ request }) => {
        received = await request.json();
        contentType = request.headers.get("Content-Type");
        return HttpResponse.json({ id: 1, name: "새 이름" });
      }),
    );

    // when
    const data = await apiSend<{ id: number; name: string }>(
      "PATCH",
      "/api/test",
      { name: "새 이름" },
    );

    // then
    expect(received).toEqual({ name: "새 이름" });
    expect(contentType).toBe("application/json");
    expect(data).toEqual({ id: 1, name: "새 이름" });
  });

  it("204 응답이면 null을 돌려준다", async () => {
    // given
    server.use(
      http.delete(
        `${baseUrl}/api/test`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    // when
    const data = await apiSend("DELETE", "/api/test");

    // then
    expect(data).toBeNull();
  });
});
