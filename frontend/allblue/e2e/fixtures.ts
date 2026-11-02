import { test as base } from "@playwright/test";

/** 테스트에서 SSE(`/api/stream`)가 어떻게 응답할지. `"ok"`는 ping을 보내고, `"fail"`은 503으로 끊는다. */
type StreamMode = "ok" | "fail";

type ApiOptions = {
  stream: StreamMode;
};

/**
 * 백엔드 없이 앱을 띄우는 E2E `test`. 헤더가 부르는 API를 `page.route`로 정해 둔다.
 *
 * - `GET /api/connections/latest`: 백엔드 실제 응답(`{"state": "NORMAL", ...}`)
 * - `GET /api/stream`: ping 하나와 `retry: 1000`을 보내고 닫는다. 브라우저가 1초 뒤 다시 연결해
 *   다음 ping을 받으므로 서버 연결은 계속 정상(4초 안에 이벤트)으로 보인다.
 *
 * @example
 * test.use({ stream: "fail" });
 */
export const test = base.extend<ApiOptions & { mockApi: void }>({
  stream: ["ok", { option: true }],
  mockApi: [
    async ({ page, stream }, use) => {
      await page.route("**/api/connections/latest", (route) =>
        route.fulfill({
          json: { state: "NORMAL", since_last_heartbeat_ms: 153 },
        }),
      );
      await page.route("**/api/stream", (route) =>
        stream === "ok"
          ? route.fulfill({
              contentType: "text/event-stream",
              body: `retry: 1000\nevent: ping\ndata: {"server_time":"${new Date().toISOString()}"}\n\n`,
            })
          : route.fulfill({ status: 503, body: "" }),
      );
      await use();
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
