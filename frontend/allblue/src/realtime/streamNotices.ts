import type {
  CollectionEvent,
  ConnectionEvent,
  HeartbeatEvent,
} from "./events";

/** 화면에 알릴 SSE 이벤트. 카드 강조 애니메이션(`useStreamEventCount`)과 목 데이터 화면의 수신 신호 그래프가 듣는다. */
export type StreamNotice =
  | { type: "collection"; event: CollectionEvent }
  | { type: "connection"; event: ConnectionEvent }
  | { type: "heartbeat"; event: HeartbeatEvent };

type Listener = (notice: StreamNotice) => void;

const listeners = new Set<Listener>();

/**
 * 받은 SSE 이벤트를 듣고 있는 화면에 알린다. `openStream`이 이벤트를 쿼리에 반영한 뒤 부른다.
 *
 * 화면 강조는 부가 효과라, 리스너 하나가 오류를 내도 다른 리스너와 이벤트 처리(알림 저장, 토스트)는 계속한다.
 * 오류는 `console.error`로 남긴다.
 */
export function emitStreamNotice(notice: StreamNotice): void {
  for (const listener of listeners) {
    try {
      listener(notice);
    } catch (error) {
      console.error(`[sse] ${notice.type} 알림을 처리하지 못했습니다.`, error);
    }
  }
}

/**
 * SSE 이벤트 알림을 듣는다.
 *
 * @returns 듣기를 멈추는 함수
 */
export function subscribeStreamNotice(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
