import { create } from "zustand";
import type { RobotState } from "../api/robots";
import { toEpochMs } from "../lib/time";

type RobotStateStore = {
  /** 가장 최근 로봇 상태. 아직 받지 못했으면 null */
  latest: RobotState | null;
  /** 지금 값보다 `ts`가 늦은 상태만 반영한다. 늦게 도착한 이벤트로 덮어쓰지 않기 위해서다. */
  receive: (state: RobotState) => void;
  /** 초기 상태로 되돌린다. 테스트에서 쓴다. */
  reset: () => void;
};

/**
 * SSE `state`(0.5초)의 최신 값. 화면은 selector로 필요한 값만 구독한다.
 *
 * @example
 * const depth = useRobotStateStore((s) => s.latest?.depth_m ?? null);
 */
export const useRobotStateStore = create<RobotStateStore>()((set) => ({
  latest: null,
  receive: (state) =>
    set((current) =>
      current.latest !== null &&
      toEpochMs(state.ts) <= toEpochMs(current.latest.ts)
        ? current
        : { latest: state },
    ),
  reset: () => set({ latest: null }),
}));
