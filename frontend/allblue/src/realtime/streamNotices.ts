import type { CollectionEvent, ConnectionEvent } from "./events";

/** 화면에 알릴 SSE 이벤트. 카드 강조 애니메이션(`useStreamEventCount`)이 듣는다. */
export type StreamNotice =
  | { type: "collection"; event: CollectionEvent }
  | { type: "connection"; event: ConnectionEvent };

type Listener = (notice: StreamNotice) => void;

const listeners = new Set<Listener>();

/** 받은 SSE 이벤트를 듣고 있는 화면에 알린다. `openStream`이 이벤트를 쿼리에 반영한 뒤 부른다. */
export function emitStreamNotice(notice: StreamNotice): void {
  for (const listener of listeners) {
    listener(notice);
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
