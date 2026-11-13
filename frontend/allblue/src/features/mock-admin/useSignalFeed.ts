import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { prunePulses } from "../../lib/signalTrace";
import type { SignalKind, SignalPulse } from "../../lib/signalTrace";
import { ROBOT_CONNECTION_VIEW, SPECIES_LABEL } from "../../lib/labels";
import { subscribeStreamNotice } from "../../realtime/streamNotices";
import { useRobotStateStore } from "../../stores/robotStateStore";

/** 목록에 남길 최근 이벤트 수 */
const RECENT_LIMIT = 5;

/** 최근 이벤트 목록의 한 줄. 자주 오는 `heartbeat`(1초)와 `state`(0.5초)는 목록에 넣지 않는다. */
export type RecentSignal = {
  id: number;
  kind: Exclude<SignalKind, "state" | "heartbeat">;
  label: string;
  /** 받은 시각(에포크 ms) */
  at: number;
};

/**
 * 받은 SSE 이벤트를 심전도 파동으로 모은다.
 *
 * 파동은 0.5초마다 쌓이므로 상태(`useState`)가 아니라 ref에 두고, 그리는 쪽이 프레임마다 읽는다.
 * heartbeat는 SSE `heartbeat`, 로봇 상태는 상태 store, 수거·연결은 화면 알림에서 받는다.
 * 드물게 오는 수거·연결 이벤트만 최근 목록(상태)에 넣어 화면에 글로 보여 준다.
 *
 * @param now 현재 시각(에포크 ms)을 돌려주는 함수. 테스트에서 바꾼다.
 * @returns `pulses`는 그릴 파동(ref), `recent`는 최신이 먼저인 최근 수거·연결 이벤트
 */
export function useSignalFeed(now: () => number = Date.now): {
  pulses: RefObject<SignalPulse[]>;
  recent: RecentSignal[];
} {
  const pulses = useRef<SignalPulse[]>([]);
  const nextId = useRef(0);
  const [recent, setRecent] = useState<RecentSignal[]>([]);

  useEffect(() => {
    const push = (kind: SignalKind, label?: string) => {
      const at = now();
      pulses.current = [
        ...prunePulses(pulses.current, at),
        { kind, at, label },
      ];
      if ((kind === "collection" || kind === "connection") && label) {
        const id = nextId.current++;
        setRecent((current) =>
          [{ id, kind, label, at }, ...current].slice(0, RECENT_LIMIT),
        );
      }
    };

    const stopState = useRobotStateStore.subscribe((state, previous) => {
      if (state.latest !== null && state.latest !== previous.latest) {
        push("state");
      }
    });
    const stopNotice = subscribeStreamNotice((notice) => {
      switch (notice.type) {
        case "heartbeat":
          push("heartbeat");
          break;
        case "collection":
          push("collection", SPECIES_LABEL[notice.event.species]);
          break;
        case "connection":
          push("connection", ROBOT_CONNECTION_VIEW[notice.event.state].label);
          break;
      }
    });
    return () => {
      stopState();
      stopNotice();
    };
  }, [now]);

  return { pulses, recent };
}
