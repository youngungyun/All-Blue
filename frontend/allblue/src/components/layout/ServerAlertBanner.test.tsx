import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StreamContext } from "../../realtime/StreamContext";
import { useConnectionStore } from "../../stores/connectionStore";
import ServerAlertBanner from "./ServerAlertBanner";

function renderBanner(reconnect = vi.fn()) {
  render(
    <StreamContext value={{ reconnect }}>
      <ServerAlertBanner />
    </StreamContext>,
  );
  return { reconnect };
}

describe("ServerAlertBanner", () => {
  it.each(["connecting", "normal"] as const)(
    "서버 연결이 %s이면 아무것도 보여 주지 않는다",
    (server) => {
      // given
      useConnectionStore.getState().setServer(server);

      // when
      renderBanner();

      // then
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("지연이면 최신이 아닐 수 있다고 알린다", () => {
    // given
    useConnectionStore.getState().setServer("delayed");

    // when
    renderBanner();

    // then
    expect(screen.getByRole("status").textContent).toContain(
      "서버 응답이 지연되고 있습니다.",
    );
  });

  it("끊기면 마지막 수신 시각을 KST로 알린다", () => {
    // given
    useConnectionStore.getState().receivePing("2026-10-19T01:31:58.000Z");
    useConnectionStore.getState().setServer("disconnected");

    // when
    renderBanner();

    // then
    expect(screen.getByRole("alert").textContent).toContain(
      "마지막 수신 10:31:58 기준 데이터",
    );
  });

  it("받은 데이터 없이 끊기면 그렇다고 알린다", () => {
    // given
    useConnectionStore.getState().setServer("disconnected");

    // when
    renderBanner();

    // then
    expect(screen.getByRole("alert").textContent).toContain(
      "아직 받은 데이터가 없습니다.",
    );
  });

  it("재연결 시도를 누르면 SSE를 다시 연다", async () => {
    // given
    const user = userEvent.setup();
    useConnectionStore.getState().setServer("disconnected");
    const { reconnect } = renderBanner();

    // when
    await user.click(screen.getByRole("button", { name: "재연결 시도" }));

    // then
    expect(reconnect).toHaveBeenCalledOnce();
  });
});
