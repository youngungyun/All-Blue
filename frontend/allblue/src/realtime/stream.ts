import type { QueryClient } from "@tanstack/react-query";
import {
  insertCollectionIntoLists,
  invalidateCollections,
} from "../api/collections";
import {
  invalidateAllConnections,
  invalidateConnectionHistory,
  setLatestConnectionState,
} from "../api/connections";
import { useConnectionStore } from "../stores/connectionStore";
import { useNotificationStore } from "../stores/notificationStore";
import { useRobotStateStore } from "../stores/robotStateStore";
import { showCollectionToast } from "./collectionToast";
import { emitStreamNotice } from "./streamNotices";
import {
  parseCollectionEvent,
  parseHeartbeatEvent,
  parseConnectionEvent,
  parsePingEvent,
  parseStateEvent,
  readEventData,
} from "./events";
import type { CollectionEvent, StreamEventName } from "./events";

/** `EventSource` 중 이 모듈이 쓰는 부분. 테스트에서 가짜 구현으로 바꾼다. */
export type StreamSource = {
  addEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
  readonly readyState: number;
};

/** 주소를 받아 SSE 연결을 만든다. 기본값은 `new EventSource(url)` */
export type CreateSource = (url: string) => StreamSource;

/** 열린 SSE 연결을 다루는 손잡이 */
export type StreamHandle = {
  /** 지금 연결을 닫고 새로 연다. 끊김 배너의 "재연결 시도" */
  reconnect: () => void;
  /** 연결과 감시 타이머를 정리한다. */
  close: () => void;
};

type StreamOptions = {
  url: string;
  queryClient: QueryClient;
  createSource?: CreateSource;
  /** 새 수거 알림. 기본값은 sonner 토스트(`showCollectionToast`). 테스트에서 바꾼다. */
  notifyCollection?: (event: CollectionEvent) => void;
};

/** ping(2초)을 한 번 놓치고 여유를 둔 시간. 넘으면 "지연" */
export const SERVER_DELAYED_MS = 4_000;
/** ping 3회. 넘으면 "끊김" (Figma 상태 정의: 6초 이상 무응답) */
export const SERVER_LOST_MS = 6_000;

/** `EventSource.CLOSED`. jsdom에는 `EventSource`가 없어서 값을 직접 둔다. */
const CLOSED = 2;

const createEventSource: CreateSource = (url) => new EventSource(url);

/**
 * SSE(`/api/stream`)에 연결하고 이벤트를 store와 쿼리 캐시에 반영한다.
 * 앱에서 `StreamProvider`가 한 번만 부른다.
 *
 * - 서버 연결 상태: 이벤트를 받을 때마다 감시 타이머를 다시 건다. 4초 동안 없으면 지연, 6초면 끊김.
 * - 재연결: 브라우저가 `retry: 3000`으로 알아서 다시 연결한다. 두 번째 `open`부터는 끊긴 동안
 *   놓쳤을 수 있는 수거·연결 쿼리를 무효화한다(`Last-Event-ID`를 쓰지 않음).
 * - 형식이 틀린 이벤트는 버리고 `console.warn`으로 남긴다.
 *
 * @see docs/communication_spec.md "4. SSE"
 */
export function openStream({
  url,
  queryClient,
  createSource = createEventSource,
  notifyCollection = showCollectionToast,
}: StreamOptions): StreamHandle {
  const connection = useConnectionStore.getState();
  let source: StreamSource;
  let opened = false;
  let delayedTimer: ReturnType<typeof setTimeout> | undefined;
  let lostTimer: ReturnType<typeof setTimeout> | undefined;

  function clearTimers() {
    clearTimeout(delayedTimer);
    clearTimeout(lostTimer);
  }

  function armTimers() {
    clearTimers();
    delayedTimer = setTimeout(
      () => connection.setServer("delayed"),
      SERVER_DELAYED_MS,
    );
    lostTimer = setTimeout(
      () => connection.setServer("disconnected"),
      SERVER_LOST_MS,
    );
  }

  /** 이름 있는 이벤트를 검증해서 받는다. 받을 때마다 서버가 살아 있다고 본다. */
  function listen<T>(
    name: StreamEventName,
    parse: (data: unknown) => T | null,
    handle: (value: T) => void,
  ) {
    source.addEventListener(name, (event) => {
      if (!(event instanceof MessageEvent) || typeof event.data !== "string") {
        return;
      }
      const value = parse(readEventData(event.data));
      if (value === null) {
        console.warn(
          `[sse] ${name} 이벤트 형식이 명세와 다릅니다.`,
          event.data,
        );
        return;
      }
      connection.setServer("normal");
      armTimers();
      handle(value);
    });
  }

  function connect() {
    source = createSource(url);
    // 첫 이벤트도 6초 안에 와야 한다.
    armTimers();

    source.addEventListener("open", () => {
      if (opened) {
        invalidateAfterReconnect(queryClient);
      }
      opened = true;
    });
    source.addEventListener("error", () => {
      // CONNECTING이면 브라우저가 다시 연결하므로 타이머에 맡긴다.
      // CLOSED면 더 시도하지 않으므로 바로 끊김으로 본다(4xx, 잘못된 Content-Type).
      if (source.readyState === CLOSED) {
        clearTimers();
        connection.setServer("disconnected");
      }
    });

    listen("ping", parsePingEvent, (ping) =>
      connection.receivePing(ping.server_time),
    );
    listen("state", parseStateEvent, (state) =>
      useRobotStateStore.getState().receive(state),
    );
    listen("connection", parseConnectionEvent, (event) => {
      setLatestConnectionState(queryClient, event.state);
      // latest는 위에서 맞췄으므로 요약·타임라인만 다시 받는다.
      invalidateConnectionHistory(queryClient);
      emitStreamNotice({ type: "connection", event });
    });
    listen("heartbeat", parseHeartbeatEvent, (event) =>
      emitStreamNotice({ type: "heartbeat", event }),
    );
    listen("collection", parseCollectionEvent, (event) => {
      // 목록에는 새 줄을 먼저 넣어 바로 보이게 하고, 무효화로 다시 받아 맞춘다(순서 중요).
      insertCollectionIntoLists(queryClient, event);
      invalidateCollections(queryClient);
      emitStreamNotice({ type: "collection", event });
      const notifications = useNotificationStore.getState();
      // 알림을 꺼도 화면 숫자·목록은 갱신하고, 토스트와 알림 목록만 건너뛴다.
      if (notifications.muted) {
        return;
      }
      notifications.add({
        id: event.id,
        species: event.species,
        collectedAt: event.collected_at,
      });
      notifyCollection(event);
    });
  }

  connect();

  return {
    reconnect() {
      source.close();
      connection.setServer("connecting");
      connect();
    },
    close() {
      clearTimers();
      source.close();
    },
  };
}

/** 끊긴 동안 놓쳤을 수 있는 데이터를 REST로 다시 받는다. 로봇 연결 상태(latest)도 포함된다. */
function invalidateAfterReconnect(queryClient: QueryClient) {
  invalidateCollections(queryClient);
  invalidateAllConnections(queryClient);
}
