import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import type { MockSimulationResponse } from "../../api/mockSimulation";
import { server } from "../../mocks/server";
import { emitStreamNotice } from "../../realtime/streamNotices";
import { useRobotStateStore } from "../../stores/robotStateStore";
import { renderWithProviders } from "../../test/render";
import MockAdminPage from "./MockAdminPage";

const URL = `${import.meta.env.VITE_API_BASE_URL}/api/admin/mock/simulation`;

const stopped: MockSimulationResponse = {
  running: false,
  collection_interval: null,
  started_at: null,
  ends_at: null,
  counts: { heartbeat: 0, state: 0, collection: 0 },
};

function running(
  interval: MockSimulationResponse["collection_interval"],
): MockSimulationResponse {
  return {
    running: true,
    collection_interval: interval,
    started_at: "2026-10-19T09:35:00.000+09:00",
    // 자동 정지 시각을 먼 미래로 두어 남은 시간이 0이 되지 않게 한다.
    ends_at: "2999-01-01T00:00:00.000+09:00",
    counts: { heartbeat: 1234, state: 2468, collection: 3 },
  };
}

/** 간격 선택 묶음 */
function intervalGroup() {
  return screen.getByRole("radiogroup", { name: "수거 기록 간격" });
}

/** 고른 간격 버튼의 글자 */
function checkedInterval(): string | null {
  return (
    within(intervalGroup())
      .getAllByRole("radio")
      .find((radio) => radio.getAttribute("aria-checked") === "true")
      ?.textContent ?? null
  );
}

describe("MockAdminPage", () => {
  it("멈춘 상태면 간격 선택(기본 보통 30초)과 시작 버튼을 보여 준다", async () => {
    // when
    renderWithProviders(<MockAdminPage />);

    // then
    const toggle = await screen.findByRole("button", {
      name: "목 데이터 시작",
    });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(
      within(intervalGroup())
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["빠르게 10초", "보통 30초", "느리게 1분"]);
    expect(checkedInterval()).toBe("보통 30초");
    expect(
      screen.getByRole("heading", { name: "실시간 수신 신호" }),
    ).toBeDefined();
  });

  it("상태를 받지 못하면 오류와 다시 시도를 보여 준다", async () => {
    // given
    server.use(
      http.get(URL, () =>
        HttpResponse.json(
          { title: "Internal Server Error", status: 500 },
          { status: 500 },
        ),
      ),
    );

    // when
    renderWithProviders(<MockAdminPage />);

    // then
    expect(
      await screen.findByRole("button", { name: "다시 시도" }),
    ).toBeDefined();
  });

  it("같은 버튼을 누르면 고른 간격으로 시작하고, 다시 누르면 멈춘다", async () => {
    // given
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      http.post(URL, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(running("fast"));
      }),
      http.delete(URL, () => HttpResponse.json(stopped)),
    );
    renderWithProviders(<MockAdminPage />);
    await user.click(await screen.findByRole("radio", { name: "빠르게 10초" }));

    // when
    await user.click(screen.getByRole("button", { name: "목 데이터 시작" }));

    // then
    const toggle = await screen.findByRole("button", {
      name: "목 데이터 정지",
    });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(bodies).toEqual([{ collection_interval: "fast" }]);
    expect(screen.getByText("1,234")).toBeDefined();
    expect(screen.getByText("2,468")).toBeDefined();
    expect(checkedInterval()).toBe("빠르게 10초");

    // when
    await user.click(toggle);

    // then
    expect(
      await screen.findByRole("button", { name: "목 데이터 시작" }),
    ).toBeDefined();
    expect(screen.queryByText("1,234")).toBeNull();
  });

  it("실행 중에는 간격을 잠그고 서버가 쓰는 간격을 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    let posted = false;
    server.use(
      http.get(URL, () => HttpResponse.json(running("slow"))),
      http.post(URL, () => {
        posted = true;
        return HttpResponse.json(running("fast"));
      }),
    );
    renderWithProviders(<MockAdminPage />);
    await screen.findByRole("button", { name: "목 데이터 정지" });

    // when
    await user.click(screen.getByRole("radio", { name: "빠르게 10초" }));

    // then
    expect(checkedInterval()).toBe("느리게 1분");
    for (const radio of within(intervalGroup()).getAllByRole("radio")) {
      expect(radio).toHaveProperty("disabled", true);
    }
    expect(
      screen.getByText("생성 중에는 바꿀 수 없습니다. 정지한 뒤 바꿔 주세요."),
    ).toBeDefined();
    expect(posted).toBe(false);
  });

  it("멈추면 간격 잠금이 풀린다", async () => {
    // given
    const user = userEvent.setup();
    server.use(
      http.get(URL, () => HttpResponse.json(running("slow"))),
      http.delete(URL, () => HttpResponse.json(stopped)),
    );
    renderWithProviders(<MockAdminPage />);

    // when
    await user.click(
      await screen.findByRole("button", { name: "목 데이터 정지" }),
    );

    // then
    await screen.findByRole("button", { name: "목 데이터 시작" });
    expect(screen.getByRole("radio", { name: "보통 30초" })).toHaveProperty(
      "disabled",
      false,
    );
    expect(
      screen.queryByText(
        "생성 중에는 바꿀 수 없습니다. 정지한 뒤 바꿔 주세요.",
      ),
    ).toBeNull();
  });

  it("시작하지 못하면 안내 문구를 보여 준다", async () => {
    // given
    const user = userEvent.setup();
    server.use(
      http.post(URL, () =>
        HttpResponse.json(
          { title: "Internal Server Error", status: 500 },
          { status: 500 },
        ),
      ),
    );
    renderWithProviders(<MockAdminPage />);

    // when
    await user.click(
      await screen.findByRole("button", { name: "목 데이터 시작" }),
    );

    // then
    expect((await screen.findByRole("alert")).textContent).toBe(
      "시작하지 못했습니다. 다시 눌러 주세요.",
    );
  });

  it("받은 수거·연결 이벤트만 최근 수신에 최신순으로 보여 준다", async () => {
    // given
    renderWithProviders(<MockAdminPage />);
    expect(
      screen.getByText("아직 받은 수거·연결 이벤트가 없습니다."),
    ).toBeDefined();

    // when
    act(() => {
      useRobotStateStore.getState().receive({
        ts: "2026-10-19T09:35:00.000+09:00",
        depth_m: null,
        angle: null,
        rc: "forward",
      });
      emitStreamNotice({
        type: "heartbeat",
        event: { received_at: "2026-10-19T09:35:00.000+09:00" },
      });
      emitStreamNotice({
        type: "collection",
        event: {
          id: 1,
          event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
          collected_at: "2026-10-19T09:35:00.000+09:00",
          species: "sea_urchin",
          depth_m: null,
        },
      });
      emitStreamNotice({
        type: "connection",
        event: {
          state: "disconnected",
          changed_at: "2026-10-19T09:35:01.000+09:00",
        },
      });
    });

    // then
    const recent = await screen.findByRole("region", { name: "최근 수신" });
    await waitFor(() =>
      expect(within(recent).getAllByRole("listitem")).toHaveLength(2),
    );
    const [first, second] = within(recent).getAllByRole("listitem");
    expect(first.textContent).toContain("연결끊김");
    expect(second.textContent).toContain("수거성게");
  });
});
