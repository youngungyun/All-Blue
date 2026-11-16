import { describe, expect, it } from "vitest";
import type { RobotState } from "../api/robots";
import { useRobotStateStore } from "./robotStateStore";

function stateAt(ts: string, depth: number): RobotState {
  return { ts, depth_m: depth, angle: null, rc: "stop" };
}

describe("useRobotStateStore", () => {
  it("더 늦은 ts의 상태로 바꾼다", () => {
    // given
    const { receive } = useRobotStateStore.getState();
    receive(stateAt("2026-10-19T09:35:00.000+09:00", 1));

    // when
    receive(stateAt("2026-10-19T09:35:00.500+09:00", 2));

    // then
    expect(useRobotStateStore.getState().latest?.depth_m).toBe(2);
  });

  it("늦게 도착한 이전 상태는 무시한다", () => {
    // given
    const { receive } = useRobotStateStore.getState();
    receive(stateAt("2026-10-19T09:35:00.500+09:00", 2));

    // when
    receive(stateAt("2026-10-19T09:35:00.000+09:00", 1));

    // then
    expect(useRobotStateStore.getState().latest?.depth_m).toBe(2);
  });

  it("오프셋이 달라도 같은 시각이면 무시한다", () => {
    // given
    const { receive } = useRobotStateStore.getState();
    receive(stateAt("2026-10-19T09:35:00.000+09:00", 2));

    // when
    receive(stateAt("2026-10-19T00:35:00.000Z", 1));

    // then
    expect(useRobotStateStore.getState().latest?.depth_m).toBe(2);
  });
});
