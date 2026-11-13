import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectionKeys } from "../api/collections";
import { connectionKeys } from "../api/connections";
import type { LatestConnection } from "../api/connections";
import { useConnectionStore } from "../stores/connectionStore";
import { useNotificationStore } from "../stores/notificationStore";
import { useRobotStateStore } from "../stores/robotStateStore";
import { createFakeSources } from "../test/fakeEventSource";
import { openStream, SERVER_DELAYED_MS, SERVER_LOST_MS } from "./stream";
import { subscribeStreamNotice } from "./streamNotices";
import type { StreamNotice } from "./streamNotices";

const PING = { server_time: "2026-10-19T09:35:00.000+09:00" };

function setup() {
  const fake = createFakeSources();
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const notifyCollection = vi.fn();
  const handle = openStream({
    url: "/api/stream",
    queryClient,
    createSource: fake.createSource,
    notifyCollection,
  });
  return { ...fake, queryClient, invalidate, notifyCollection, handle };
}

describe("openStream", () => {
  /** 테스트에서 건 알림 구독. 끝나면 푼다. */
  let unsubscribe = () => {};

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    unsubscribe();
    unsubscribe = () => {};
    vi.useRealTimers();
  });

  it("주어진 주소로 연결하고 첫 이벤트 전에는 연결 중이다", () => {
    // given
    // when
    const { latest } = setup();

    // then
    expect(latest().url).toBe("/api/stream");
    expect(useConnectionStore.getState().server).toBe("connecting");
  });

  it("ping을 받으면 서버 연결을 정상으로 바꾸고 서버 시각을 남긴다", () => {
    // given
    const { latest } = setup();

    // when
    latest().emit("ping", PING);

    // then
    expect(useConnectionStore.getState().server).toBe("normal");
    expect(useConnectionStore.getState().lastServerTime).toBe(PING.server_time);
  });

  it("이벤트가 4초 동안 없으면 지연, 6초면 끊김으로 바꾼다", () => {
    // given
    const { latest } = setup();
    latest().emit("ping", PING);

    // when
    vi.advanceTimersByTime(SERVER_DELAYED_MS);
    const delayed = useConnectionStore.getState().server;
    vi.advanceTimersByTime(SERVER_LOST_MS - SERVER_DELAYED_MS);

    // then
    expect(delayed).toBe("delayed");
    expect(useConnectionStore.getState().server).toBe("disconnected");
  });

  it("ping이 아닌 이벤트도 서버가 살아 있다는 신호로 본다", () => {
    // given
    const { latest } = setup();

    // when
    vi.advanceTimersByTime(SERVER_DELAYED_MS - 1);
    latest().emit("state", {
      ts: "2026-10-19T09:35:00.000+09:00",
      depth_m: 2.35,
      q: null,
      rc: "stop",
    });
    vi.advanceTimersByTime(SERVER_DELAYED_MS - 1);

    // then
    expect(useConnectionStore.getState().server).toBe("normal");
  });

  it("끊김 뒤에 이벤트가 다시 오면 정상으로 돌아온다", () => {
    // given
    const { latest } = setup();
    vi.advanceTimersByTime(SERVER_LOST_MS);

    // when
    latest().emit("ping", PING);

    // then
    expect(useConnectionStore.getState().server).toBe("normal");
  });

  it("브라우저가 재연결을 포기하면 바로 끊김으로 바꾼다", () => {
    // given
    const { latest } = setup();
    latest().emit("ping", PING);

    // when
    latest().fail({ closed: true });

    // then
    expect(useConnectionStore.getState().server).toBe("disconnected");
  });

  it("브라우저가 재연결 중이면 상태를 바로 바꾸지 않는다", () => {
    // given
    const { latest } = setup();
    latest().emit("ping", PING);

    // when
    latest().fail({ closed: false });

    // then
    expect(useConnectionStore.getState().server).toBe("normal");
  });

  it("state 이벤트를 받으면 로봇 상태 store를 바꾼다", () => {
    // given
    const { latest } = setup();
    const state = {
      ts: "2026-10-19T09:35:00.000+09:00",
      depth_m: null,
      q: { w: 0.9987, x: 0.0123, y: -0.0241, z: 0.0432 },
      rc: "forward",
    };

    // when
    latest().emit("state", state);

    // then
    expect(useRobotStateStore.getState().latest).toEqual(state);
  });

  it("형식이 틀린 이벤트는 버리고 경고를 남긴 뒤 다음 이벤트를 처리한다", () => {
    // given
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {
      // 경고 내용은 아래에서 확인한다.
    });
    const { latest } = setup();

    // when
    latest().emit("ping", "{not json");
    const afterBroken = useConnectionStore.getState().server;
    latest().emit("ping", PING);

    // then
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("ping"),
      "{not json",
    );
    expect(afterBroken).toBe("connecting");
    expect(useConnectionStore.getState().server).toBe("normal");
  });

  it("connection 이벤트는 latest 캐시를 바꾸고 요약·타임라인만 무효화한 뒤 화면에 알린다", () => {
    // given
    const { latest, queryClient, invalidate } = setup();
    const notices: StreamNotice[] = [];
    unsubscribe = subscribeStreamNotice((notice) => notices.push(notice));
    queryClient.setQueryData<LatestConnection>(connectionKeys.latest(), {
      state: "normal",
      since_last_heartbeat_ms: 153,
    });

    // when
    latest().emit("connection", {
      state: "disconnected",
      changed_at: "2026-10-19T09:35:00.000+09:00",
    });

    // then
    expect(
      queryClient.getQueryData<LatestConnection>(connectionKeys.latest()),
    ).toEqual({ state: "disconnected", since_last_heartbeat_ms: null });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: connectionKeys.summary(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: connectionKeys.timeline(),
    });
    expect(invalidate).not.toHaveBeenCalledWith({
      queryKey: connectionKeys.latest(),
    });
    expect(notices).toEqual([
      {
        type: "connection",
        event: {
          state: "disconnected",
          changed_at: "2026-10-19T09:35:00.000+09:00",
        },
      },
    ]);
  });

  it("heartbeat 이벤트는 쿼리를 건드리지 않고 화면에 알린다", () => {
    // given
    const { latest, invalidate } = setup();
    const notices: StreamNotice[] = [];
    unsubscribe = subscribeStreamNotice((notice) => notices.push(notice));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    // when
    latest().emit("heartbeat", {
      received_at: "2026-10-19T09:35:00.000+09:00",
    });
    latest().emit("heartbeat", { received_at: 123 });

    // then
    expect(invalidate).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    expect(notices).toEqual([
      {
        type: "heartbeat",
        event: { received_at: "2026-10-19T09:35:00.000+09:00" },
      },
    ]);
  });

  it("collection 이벤트를 받으면 받아 둔 최신순 목록 맨 앞에 넣은 뒤 다시 받도록 무효화한다", () => {
    // given
    const { latest, queryClient } = setup();
    const params = { order: "desc" } as const;
    queryClient.setQueryData(collectionKeys.list(params), {
      pages: [{ items: [], next_cursor: null }],
      pageParams: [null],
    });
    const event = {
      id: 1523,
      event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
      collected_at: "2026-10-19T10:32:20.000+09:00",
      species: "starfish",
      depth_m: 1.2,
    };

    // when
    latest().emit("collection", event);

    // then
    const list = queryClient.getQueryState(collectionKeys.list(params));
    expect(list?.data).toEqual({
      pages: [{ items: [event], next_cursor: null }],
      pageParams: [null],
    });
    // 넣은 뒤에 무효화해야 다시 받을 대상으로 남는다.
    expect(list?.isInvalidated).toBe(true);
  });

  it("collection 이벤트를 받으면 수거 쿼리를 무효화하고 화면에 알린 뒤 새 수거 알림을 띄운다", () => {
    // given
    const { latest, invalidate, notifyCollection } = setup();
    const notices: StreamNotice[] = [];
    unsubscribe = subscribeStreamNotice((notice) => notices.push(notice));
    const event = {
      id: 1523,
      event_id: "b7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
      collected_at: "2026-10-19T10:32:20.000+09:00",
      species: "starfish",
      depth_m: null,
    };

    // when
    latest().emit("collection", event);

    // then
    expect(invalidate).toHaveBeenCalledWith({ queryKey: collectionKeys.all });
    expect(notifyCollection).toHaveBeenCalledWith(event);
    expect(notices).toEqual([{ type: "collection", event }]);
    expect(useNotificationStore.getState().items).toEqual([
      {
        id: 1523,
        species: "starfish",
        collectedAt: "2026-10-19T10:32:20.000+09:00",
        read: false,
      },
    ]);
  });

  it("알림을 꺼 두면 수거 쿼리만 무효화하고 토스트와 알림 목록은 건너뛴다", () => {
    // given
    const { latest, invalidate, notifyCollection } = setup();
    useNotificationStore.getState().setMuted(true);

    // when
    latest().emit("collection", {
      id: 1524,
      event_id: "c7f1c2e0-4a3d-4f8b-9c21-5e6d7a8b9c0d",
      collected_at: "2026-10-19T10:33:20.000+09:00",
      species: "sea_urchin",
      depth_m: 1.2,
    });

    // then
    expect(invalidate).toHaveBeenCalledWith({ queryKey: collectionKeys.all });
    expect(notifyCollection).not.toHaveBeenCalled();
    expect(useNotificationStore.getState().items).toEqual([]);
  });

  it("다시 연결됐을 때만 놓친 데이터를 무효화한다", () => {
    // given
    const { latest, invalidate } = setup();
    latest().open();
    const afterFirstOpen = invalidate.mock.calls.length;

    // when
    latest().open();

    // then
    expect(afterFirstOpen).toBe(0);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: collectionKeys.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: connectionKeys.all });
  });

  it("재연결 시도는 지금 연결을 닫고 새로 연다", () => {
    // given
    const { sources, handle, latest } = setup();
    latest().emit("ping", PING);

    // when
    handle.reconnect();

    // then
    expect(sources).toHaveLength(2);
    expect(sources[0].closed).toBe(true);
    expect(sources[1].closed).toBe(false);
    expect(useConnectionStore.getState().server).toBe("connecting");
  });

  it("close 뒤에는 연결이 닫히고 감시 타이머가 상태를 바꾸지 않는다", () => {
    // given
    const { latest, handle } = setup();

    // when
    handle.close();
    vi.advanceTimersByTime(SERVER_LOST_MS);

    // then
    expect(latest().closed).toBe(true);
    expect(useConnectionStore.getState().server).toBe("connecting");
  });
});
