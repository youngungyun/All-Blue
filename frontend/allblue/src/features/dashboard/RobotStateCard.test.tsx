import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RobotState } from "../../api/robots";
import { useRobotStateStore } from "../../stores/robotStateStore";
import RobotStateCard from "./RobotStateCard";

const STATE: RobotState = {
  ts: "2026-10-19T09:35:00.000+09:00",
  depth_m: 2.35,
  q: { w: Math.cos(Math.PI / 4), x: 0, y: 0, z: Math.sin(Math.PI / 4) },
  rc: "forward",
};

/** 자세 칸(`dt` 이름 → `dd` 값) */
function angle(name: string) {
  return screen.getByText(name, { selector: "dt" }).nextElementSibling
    ?.textContent;
}

describe("RobotStateCard", () => {
  it("상태를 받기 전에는 기다리는 중이라고 알린다", () => {
    // given
    // when
    render(<RobotStateCard />);

    // then
    expect(screen.getByRole("status").textContent).toBe(
      "로봇 상태를 기다리는 중…",
    );
  });

  it("상태를 받기 전에도 자세 영역은 자세 정보 없음을 보여 주고, 각도와 RC 명령 자리만 로딩 상태로 둔다", () => {
    // given
    // when
    render(<RobotStateCard />);

    // then
    expect(screen.getByText("자세 정보 없음")).toBeDefined();
    expect(screen.queryByText("roll", { selector: "dt" })).toBeNull();
    expect(screen.queryByRole("list", { name: "RC 명령" })).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("첫 상태를 받으면 각도와 RC 명령이 로딩 상태를 대신한다", () => {
    // given
    render(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("list", { name: "RC 명령" })).toBeDefined();
  });

  it("쿼터니언으로 계산한 roll·pitch·yaw를 보여 준다", () => {
    // given
    render(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive(STATE));

    // then
    expect(angle("roll")).toBe("0.0°");
    expect(angle("pitch")).toBe("0.0°");
    expect(angle("yaw(방향)")).toBe("90.0°");
  });

  it("자세 값이 없으면 -와 자세 정보 없음을 보여 준다", () => {
    // given
    render(<RobotStateCard />);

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
    render(<RobotStateCard />);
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
    render(<RobotStateCard />);

    // when
    act(() => useRobotStateStore.getState().receive({ ...STATE, rc: "up" }));

    // then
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
    render(<RobotStateCard />);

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
