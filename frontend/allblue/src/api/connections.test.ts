import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ApiError } from "./client";
import {
  connectionKeys,
  fetchLatestConnection,
  setLatestConnectionState,
  toConnectionState,
} from "./connections";
import type { LatestConnection } from "./connections";

const latestUrl = `${import.meta.env.VITE_API_BASE_URL}/api/connections/latest`;

describe("toConnectionState", () => {
  it("대문자와 소문자를 같은 상태로 맞춘다", () => {
    // given
    // when
    // then
    expect(toConnectionState("NORMAL")).toBe("normal");
    expect(toConnectionState("delayed")).toBe("delayed");
    expect(toConnectionState("UNKNOWN")).toBe("unknown");
  });

  it("모르는 값이면 null을 돌려준다", () => {
    // given
    // when
    // then
    expect(toConnectionState("sleeping")).toBeNull();
    expect(toConnectionState(1)).toBeNull();
  });
});

describe("fetchLatestConnection", () => {
  it("대문자 상태를 소문자로 맞춰 돌려준다", async () => {
    // given
    server.use(
      http.get(latestUrl, () =>
        HttpResponse.json({ state: "DELAYED", since_last_heartbeat_ms: 2400 }),
      ),
    );

    // when
    const latest = await fetchLatestConnection();

    // then
    expect(latest).toEqual({ state: "delayed", since_last_heartbeat_ms: 2400 });
  });

  it("모르는 상태면 unknown으로 둔다", async () => {
    // given
    server.use(
      http.get(latestUrl, () =>
        HttpResponse.json({ state: "SLEEPING", since_last_heartbeat_ms: null }),
      ),
    );

    // when
    const latest = await fetchLatestConnection();

    // then
    expect(latest).toEqual({ state: "unknown", since_last_heartbeat_ms: null });
  });

  it("오류 응답이면 ApiError를 던진다", async () => {
    // given
    server.use(
      http.get(latestUrl, () =>
        HttpResponse.json(
          { title: "Internal Server Error", status: 500 },
          { status: 500 },
        ),
      ),
    );

    // when
    const request = fetchLatestConnection();

    // then
    await expect(request).rejects.toBeInstanceOf(ApiError);
  });
});

describe("setLatestConnectionState", () => {
  it("진행 중인 latest 요청이 늦게 끝나도 SSE 값을 덮어쓰지 않는다", async () => {
    // given
    let respond = () => {};
    const responded = new Promise<void>((resolve) => {
      respond = resolve;
    });
    server.use(
      http.get(latestUrl, async () => {
        await responded;
        return HttpResponse.json({
          state: "NORMAL",
          since_last_heartbeat_ms: 153,
        });
      }),
    );
    const queryClient = new QueryClient();
    const fetching = queryClient
      .fetchQuery({
        queryKey: connectionKeys.latest(),
        queryFn: ({ signal }) => fetchLatestConnection(signal),
      })
      .catch(() => undefined);

    // when
    setLatestConnectionState(queryClient, "disconnected");
    respond();
    await fetching;

    // then
    expect(
      queryClient.getQueryData<LatestConnection>(connectionKeys.latest())
        ?.state,
    ).toBe("disconnected");
  });

  it("캐시가 비어 있어도 SSE 상태로 값을 만든다", () => {
    // given
    const queryClient = new QueryClient();

    // when
    setLatestConnectionState(queryClient, "disconnected");

    // then
    expect(
      queryClient.getQueryData<LatestConnection>(connectionKeys.latest()),
    ).toEqual({ state: "disconnected", since_last_heartbeat_ms: null });
  });
});
