import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { useConnectionStore } from "../../stores/connectionStore";
import { renderWithProviders } from "../../test/render";
import ConnectionStatus from "./ConnectionStatus";

const latestUrl = `${import.meta.env.VITE_API_BASE_URL}/api/connections/latest`;

/** "로봇 연결"·"서버 연결" 항목의 값(dd) */
function valueOf(name: string) {
  const term = screen.getByText(name, { selector: "dt" });
  const item = term.parentElement;
  if (item === null) {
    throw new Error(`${name} 항목이 없습니다.`);
  }
  return within(item).getByRole("definition");
}

/** latest가 주어진 상태로 응답하게 하고, 요청이 왔는지 알려 주는 함수를 돌려준다. */
function respondLatest(state: string) {
  let requested = false;
  server.use(
    http.get(latestUrl, () => {
      requested = true;
      return HttpResponse.json({ state, since_last_heartbeat_ms: 4200 });
    }),
  );
  return () => requested;
}

describe("ConnectionStatus", () => {
  it("응답 전에는 로봇 연결에 스피너를, 응답 후에는 정상으로 보여 준다", async () => {
    // given
    renderWithProviders(<ConnectionStatus />);

    // when
    const before = within(valueOf("로봇 연결")).queryByRole("img", {
      name: "확인 중",
    });

    // then
    expect(before).not.toBeNull();
    await expect.poll(() => valueOf("로봇 연결").textContent).toBe("정상");
  });

  it.each([
    ["DELAYED", "지연"],
    ["DISCONNECTED", "끊김"],
    ["UNKNOWN", "알 수 없음"],
  ])("로봇 연결 %s를 %s으로만 보여 준다", async (state, label) => {
    // given
    const requested = respondLatest(state);

    // when
    renderWithProviders(<ConnectionStatus />);

    // then
    await expect.poll(requested).toBe(true);
    await expect.poll(() => valueOf("로봇 연결").textContent).toBe(label);
  });

  it("latest 요청이 실패하면 알 수 없음으로 둔다", async () => {
    // given
    let requested = false;
    server.use(
      http.get(latestUrl, () => {
        requested = true;
        return HttpResponse.json(
          { title: "Internal Server Error", status: 500 },
          { status: 500 },
        );
      }),
    );

    // when
    renderWithProviders(<ConnectionStatus />);

    // then
    await expect.poll(() => requested).toBe(true);
    expect(valueOf("로봇 연결").textContent).toBe("알 수 없음");
  });

  it("첫 이벤트 전에는 스피너를, 이후에는 상태 배지를 보여 준다", () => {
    // given
    renderWithProviders(<ConnectionStatus />);
    const connecting = within(valueOf("서버 연결")).queryByRole("img", {
      name: "연결 중",
    });

    // when
    act(() => useConnectionStore.getState().setServer("disconnected"));

    // then
    expect(connecting).not.toBeNull();
    expect(valueOf("서버 연결").textContent).toBe("끊김");
  });

  it("정상일 때만 연결 배지의 점이 뛴다", async () => {
    // given
    const isBeating = (name: string) =>
      valueOf(name).querySelector(".animate-heartbeat") !== null;
    renderWithProviders(<ConnectionStatus />);
    await expect.poll(() => valueOf("로봇 연결").textContent).toBe("정상");

    // when
    const serverBeforeEvent = isBeating("서버 연결");
    act(() => useConnectionStore.getState().setServer("normal"));

    // then
    expect(isBeating("로봇 연결")).toBe(true);
    expect(serverBeforeEvent).toBe(false);
    expect(isBeating("서버 연결")).toBe(true);
  });

  it("로봇 연결 i 아이콘을 누르면 상태별 조건을 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<ConnectionStatus />);

    // when
    await user.click(
      screen.getByRole("button", { name: "로봇 연결 상태 설명" }),
    );

    // then
    const items = within(await screen.findByRole("tooltip")).getAllByRole(
      "listitem",
    );
    expect(items.map((item) => item.textContent)).toEqual([
      "정상3초 안에 신호를 받음",
      "지연3초 넘게 신호가 없음",
      "끊김6초 넘게 신호가 없음",
      "알 수 없음상태를 확인할 수 없음",
    ]);
  });

  it("서버 연결 i 아이콘을 누르면 감시 시간 조건을 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    renderWithProviders(<ConnectionStatus />);

    // when
    await user.click(
      screen.getByRole("button", { name: "서버 연결 상태 설명" }),
    );

    // then
    const items = within(await screen.findByRole("tooltip")).getAllByRole(
      "listitem",
    );
    expect(items.map((item) => item.textContent)).toEqual([
      "정상실시간으로 받고 있음",
      "지연4초 넘게 응답이 없음",
      "끊김6초 넘게 응답이 없음",
    ]);
  });
});
