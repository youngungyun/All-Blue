import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { showCollectionToast } from "../../realtime/collectionToast";
import { renderRoutes } from "../../test/render";
import AppToaster from "./AppToaster";

const EVENT = {
  id: 1523,
  event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
  collected_at: "2026-10-19T10:31:42.000+09:00",
  species: "sea_urchin",
  depth_m: 2.35,
} as const;

function renderToaster() {
  renderRoutes([
    { path: "/", element: <AppToaster /> },
    { path: "/stats", element: <p>통계 화면</p> },
  ]);
}

describe("AppToaster", () => {
  afterEach(() => {
    // sonner는 알림 목록을 모듈에 들고 있어 테스트 사이에 남는다.
    act(() => {
      toast.dismiss();
    });
  });

  it("짧은 문구와 수거 시각만 보여 준다", async () => {
    // given
    renderToaster();

    // when
    act(() => showCollectionToast(EVENT));

    // then
    expect(await screen.findByText("새로운 수거가 발생했습니다")).toBeDefined();
    expect(screen.getByText("10:31:42")).toBeDefined();
  });

  it("같은 수거가 두 번 와도 알림은 하나만 남는다", async () => {
    // given
    renderToaster();

    // when
    act(() => {
      showCollectionToast(EVENT);
      showCollectionToast(EVENT);
    });

    // then
    await screen.findByText("새로운 수거가 발생했습니다");
    expect(screen.getAllByText("새로운 수거가 발생했습니다")).toHaveLength(1);
  });

  it("X 버튼으로 알림을 닫을 수 있다", async () => {
    // given
    const user = userEvent.setup();
    renderToaster();
    act(() => showCollectionToast(EVENT));
    await screen.findByText("새로운 수거가 발생했습니다");

    // when
    await user.click(screen.getByRole("button", { name: "알림 닫기" }));

    // then
    await waitFor(() =>
      expect(screen.queryByText("새로운 수거가 발생했습니다")).toBeNull(),
    );
  });

  it("기록 보기를 누르면 통계 화면으로 이동한다", async () => {
    // given
    const user = userEvent.setup();
    renderToaster();
    act(() => showCollectionToast(EVENT));

    // when
    await user.click(await screen.findByRole("link", { name: "기록 보기" }));

    // then
    expect(await screen.findByText("통계 화면")).toBeDefined();
  });
});
