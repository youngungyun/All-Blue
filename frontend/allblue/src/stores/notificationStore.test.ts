import { describe, expect, it } from "vitest";
import {
  collectionRecordPath,
  NOTIFICATION_MUTED_STORAGE_KEY,
  selectUnreadCount,
  useNotificationStore,
} from "./notificationStore";

function addCollection(id: number) {
  useNotificationStore.getState().add({
    id,
    species: "starfish",
    collectedAt: "2026-10-19T10:31:42.000+09:00",
  });
}

describe("useNotificationStore", () => {
  it("새 알림을 맨 앞에 넣고 같은 수거는 한 번만 넣는다", () => {
    // given
    addCollection(1);

    // when
    addCollection(2);
    addCollection(1);

    // then
    expect(
      useNotificationStore.getState().items.map((item) => item.id),
    ).toEqual([2, 1]);
  });

  it("누른 알림만 확인한 것으로 바꿔 읽지 않은 수에서 뺀다", () => {
    // given
    addCollection(1);
    addCollection(2);

    // when
    useNotificationStore.getState().markRead(1);

    // then
    expect(selectUnreadCount(useNotificationStore.getState())).toBe(1);
  });

  it("전부 확인하면 읽지 않은 알림이 없다", () => {
    // given
    addCollection(1);
    addCollection(2);

    // when
    useNotificationStore.getState().markAllRead();

    // then
    expect(selectUnreadCount(useNotificationStore.getState())).toBe(0);
  });

  it("50개를 넘으면 오래된 알림부터 지운다", () => {
    // given
    for (let id = 1; id <= 51; id += 1) {
      addCollection(id);
    }

    // when
    const items = useNotificationStore.getState().items;

    // then
    expect(items).toHaveLength(50);
    expect(items.at(-1)?.id).toBe(2);
  });
});

describe("useNotificationStore 알림 끄기", () => {
  it("알림 끄기 설정을 저장해 새로고침해도 유지한다", () => {
    // given
    const { setMuted } = useNotificationStore.getState();

    // when
    setMuted(true);
    const saved = localStorage.getItem(NOTIFICATION_MUTED_STORAGE_KEY);
    setMuted(false);

    // then
    expect(saved).toBe("true");
    expect(localStorage.getItem(NOTIFICATION_MUTED_STORAGE_KEY)).toBe("false");
    expect(useNotificationStore.getState().muted).toBe(false);
  });
});

describe("collectionRecordPath", () => {
  it("통계 화면에서 해당 수거 기록을 여는 주소를 만든다", () => {
    // given
    // when
    // then
    expect(collectionRecordPath(1523)).toBe("/stats?collection=1523");
  });
});
