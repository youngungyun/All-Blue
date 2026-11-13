import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { useNotificationStore } from "../../stores/notificationStore";
import { renderRoutes } from "../../test/render";
import NotificationBell from "./NotificationBell";

function CurrentLocation() {
  const location = useLocation();
  return <p>현재 주소 {location.pathname + location.search}</p>;
}

function renderBell() {
  renderRoutes([
    { path: "/", element: <NotificationBell /> },
    { path: "/stats", element: <CurrentLocation /> },
  ]);
}

function addCollections() {
  act(() => {
    const { add } = useNotificationStore.getState();
    add({
      id: 1,
      species: "starfish",
      collectedAt: "2026-10-19T10:31:42.000+09:00",
    });
    add({
      id: 2,
      species: "sea_urchin",
      collectedAt: "2026-10-19T10:32:20.000+09:00",
    });
  });
}

describe("NotificationBell", () => {
  it("알림이 없으면 숫자 없이 벨만 보이고 목록에 없다고 알린다", async () => {
    // given
    const user = userEvent.setup();
    renderBell();

    // when
    await user.click(screen.getByRole("button", { name: "알림" }));

    // then
    expect(await screen.findByText("새 알림이 없습니다.")).toBeDefined();
    expect(
      screen
        .getByRole("button", { name: "전부 확인" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("확인하지 않은 알림 수를 보여 주고, 누르면 최근 것부터 목록을 연다", async () => {
    // given
    const user = userEvent.setup();
    renderBell();
    addCollections();

    // when
    await user.click(
      screen.getByRole("button", { name: "알림, 확인하지 않은 알림 2개" }),
    );

    // then
    const items = within(await screen.findByRole("list", { name: "알림 목록" }))
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(items).toEqual([
      "새로운 수거 · 성게 (확인 안 함)10:32:20",
      "새로운 수거 · 불가사리 (확인 안 함)10:31:42",
    ]);
  });

  it("알림을 누르면 그 수거 기록으로 가고 읽지 않은 수에서 빠진다", async () => {
    // given
    const user = userEvent.setup();
    renderBell();
    addCollections();
    await user.click(
      screen.getByRole("button", { name: "알림, 확인하지 않은 알림 2개" }),
    );

    // when
    await user.click(
      await screen.findByRole("link", { name: /새로운 수거 · 불가사리/ }),
    );

    // then
    expect(
      await screen.findByText("현재 주소 /stats?collection=1"),
    ).toBeDefined();
    expect(
      useNotificationStore.getState().items.map((item) => [item.id, item.read]),
    ).toEqual([
      [2, false],
      [1, true],
    ]);
  });

  it("전부 확인을 누르면 숫자가 사라지고 모두 확인한 모양이 된다", async () => {
    // given
    const user = userEvent.setup();
    renderBell();
    addCollections();
    await user.click(
      screen.getByRole("button", { name: "알림, 확인하지 않은 알림 2개" }),
    );

    // when
    await user.click(await screen.findByRole("button", { name: "전부 확인" }));

    // then
    expect(screen.getByRole("button", { name: "알림" })).toBeDefined();
    expect(screen.queryByText(/확인 안 함/)).toBeNull();
  });

  it("알림 끄기를 누르면 꺼진 벨로 바뀌고, 다시 누르면 켜진다", async () => {
    // given
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "알림" }));

    // when
    await user.click(await screen.findByRole("button", { name: "알림 끄기" }));
    const off = {
      muted: useNotificationStore.getState().muted,
      trigger: screen.queryByRole("button", { name: "알림, 꺼짐" }) !== null,
      notice:
        screen.queryByText("알림이 꺼져 있어 새 수거를 알리지 않습니다.") !==
        null,
    };
    await user.click(screen.getByRole("button", { name: "알림 켜기" }));

    // then
    expect(off).toEqual({ muted: true, trigger: true, notice: true });
    expect(useNotificationStore.getState().muted).toBe(false);
    expect(screen.getByRole("button", { name: "알림" })).toBeDefined();
  });
});
