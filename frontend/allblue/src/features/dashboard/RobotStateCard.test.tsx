import { act, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it, vi } from "vitest";
import type { RobotState } from "../../api/robots";
import { server } from "../../mocks/server";
import { useRobotStateStore } from "../../stores/robotStateStore";
import { renderWithProviders } from "../../test/render";
import RobotStateCard from "./RobotStateCard";

const STATE: RobotState = {
  ts: "2026-10-19T09:35:00.000+09:00",
  depth_m: 2.35,
  q: { w: Math.cos(Math.PI / 4), x: 0, y: 0, z: Math.sin(Math.PI / 4) },
  rc: "forward",
};

const latestUrl = `${import.meta.env.VITE_API_BASE_URL}/api/robots/latest`;

/** 저장된 마지막 상태. SSE로 받는 `STATE`보다 5분 이르다. */
const STORED: RobotState = {
  ts: "2026-10-19T09:30:00.000+09:00",
  depth_m: 1.8,
  q: { w: 1, x: 0, y: 0, z: 0 },
  rc: "stop",
};

/** 지금 강조된 RC 명령 칩의 글자 */
function currentChip() {
  return within(screen.getByRole("list", { name: "RC 명령" }))
    .getAllByRole("listitem")
    .find((chip) => chip.getAttribute("aria-current") === "true")?.textContent;
}

/** 자세 칸(`dt` 이름 → `dd` 값) */
function angle(name: string) {
  return screen.getByText(name, { selector: "dt" }).nextElementSibling
    ?.textContent;
}

describe("RobotStateCard", () => {
  it("SSE 상태를 받기 전에는 저장된 마지막 상태를 보여 준다", async () => {
    // given
    server.use(http.get(latestUrl, () => HttpResponse.json(STORED)));

    // when
    renderWithProviders(<RobotStateCard />);

    // then
    await screen.findByRole("list", { name: "RC 명령" });
    expect(currentChip()).toBe("정지");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("SSE 상태가 저장된 상태보다 늦으면 SSE 상태를 보여 준다", async () => {
    // given
    server.use(http.get(latestUrl, () => HttpResponse.json(STORED)));
    renderWithProviders(<RobotStateCard />);
    await screen.findByRole("list", { name: "RC 명령" });

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(currentChip()).toBe("전진");
  });

  it("저장된 상태가 더 늦게 측정됐으면 먼저 온 SSE 상태보다 저장된 상태를 보여 준다", async () => {
    // given
    server.use(http.get(latestUrl, () => HttpResponse.json(STATE)));
    renderWithProviders(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive(STORED));

    // then
    await vi.waitFor(() => expect(currentChip()).toBe("전진"));
  });

  it("저장된 상태가 없으면(404) 상태 없음을 알리고, SSE 상태를 받으면 그것을 보여 준다", async () => {
    // given
    server.use(
      http.get(latestUrl, () =>
        HttpResponse.json(
          { status: 404, title: "Not Found", code: "NOT_FOUND" },
          { status: 404 },
        ),
      ),
    );
    renderWithProviders(<RobotStateCard />);
    expect(
      await screen.findByText("저장된 로봇 상태가 없습니다."),
    ).toBeDefined();

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(screen.queryByText("저장된 로봇 상태가 없습니다.")).toBeNull();
    expect(currentChip()).toBe("전진");
  });

  it("저장된 상태를 불러오지 못하면 오류와 다시 시도 버튼을 보여 준다", async () => {
    // given
    server.use(
      http.get(latestUrl, () =>
        HttpResponse.json(
          {
            status: 500,
            title: "Internal Server Error",
            code: "INTERNAL_SERVER_ERROR",
          },
          { status: 500 },
        ),
      ),
    );

    // when
    renderWithProviders(<RobotStateCard />);

    // then
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeDefined();
  });

  it("상태를 받기 전에는 기다리는 중이라고 알린다", () => {
    // given
    // when
    renderWithProviders(<RobotStateCard />);

    // then
    expect(screen.getByRole("status").textContent).toBe(
      "로봇 상태를 기다리는 중…",
    );
  });

  it("상태를 받기 전에도 자세 영역은 자세 정보 없음을 보여 주고, 각도와 RC 명령 자리만 로딩 상태로 둔다", () => {
    // given
    // when
    renderWithProviders(<RobotStateCard />);

    // then
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
    expect(screen.queryByText("roll", { selector: "dt" })).toBeNull();
    expect(screen.queryByRole("list", { name: "RC 명령" })).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("첫 상태를 받으면 각도와 RC 명령이 로딩 상태를 대신한다", () => {
    // given
    renderWithProviders(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("list", { name: "RC 명령" })).toBeDefined();
  });

  it("쿼터니언으로 계산한 roll·pitch·yaw를 보여 준다", () => {
    // given
    renderWithProviders(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(angle("roll")).toBe("0.0°");
    expect(angle("pitch")).toBe("0.0°");
    expect(angle("yaw(방향)")).toBe("90.0°");
  });

  it("자세 값이 없으면 -와 자세 정보 없음을 보여 준다", () => {
    // given
    renderWithProviders(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive({ ...STATE, q: null }));

    // then
    expect(angle("roll")).toBe("-");
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
  });

  it("측정 시각이 몇 초 전인지 보여 주고 1초마다 늘린다", () => {
    // given
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-19T09:35:03.200+09:00"));
    renderWithProviders(<RobotStateCard />);
    act(() => useRobotStateStore.getState().receive(STATE));
    const first = screen.getByText(/초 전$/).textContent;

    // when
    act(() => vi.advanceTimersByTime(1_000));

    // then
    expect(first).toBe("3초 전");
    expect(screen.getByText(/초 전$/).textContent).toBe("4초 전");
    vi.useRealTimers();
  });

  it("지금 RC 명령의 칩만 현재 항목으로 표시한다", () => {
    // given
    renderWithProviders(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive({ ...STATE, rc: "up" }));

    // then
    expect(screen.getByRole("heading", { name: "RC 명령" })).toBeDefined();
    const chips = within(screen.getByRole("list", { name: "RC 명령" }))
      .getAllByRole("listitem")
      .map((chip) => [chip.textContent, chip.getAttribute("aria-current")]);
    expect(chips).toEqual([
      ["정지", null],
      ["전진", null],
      ["후진", null],
      ["좌회전", null],
      ["우회전", null],
      ["상승", "true"],
      ["하강", null],
    ]);
  });

  it("RC 신호가 없으면 어떤 칩도 강조하지 않고 신호 없음을 보여 준다", () => {
    // given
    renderWithProviders(<RobotStateCard />);

    // when
    act(() =>
      useRobotStateStore.getState().receive({ ...STATE, rc: "no_signal" }),
    );

    // then
    expect(screen.getByText("RC 신호 없음")).toBeDefined();
    expect(
      within(screen.getByRole("list", { name: "RC 명령" }))
        .getAllByRole("listitem")
        .some((chip) => chip.getAttribute("aria-current") === "true"),
    ).toBe(false);
  });
});
