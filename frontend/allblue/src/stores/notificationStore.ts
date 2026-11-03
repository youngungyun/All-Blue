import { create } from "zustand";
import type { Species } from "../api/collections";

/** 새 수거 알림 하나 */
export type CollectionNotification = {
  /** 수거 기록 id. 같은 수거가 두 번 와도 알림은 하나다. */
  id: number;
  species: Species;
  /** 수거 시각 (ISO 8601, KST 오프셋) */
  collectedAt: string;
  /** 사용자가 눌러서(또는 "전부 확인"으로) 확인했는지 */
  read: boolean;
};

/** 목록에 남길 최대 개수. 오래된 것부터 지운다. */
const MAX_NOTIFICATIONS = 50;

/** 알림 끄기 설정을 저장하는 localStorage 키 */
export const NOTIFICATION_MUTED_STORAGE_KEY = "allblue-notifications-muted";

/**
 * 저장된 알림 끄기 설정을 읽는다.
 *
 * @returns 저장 값이 없거나 저장소를 쓸 수 없으면 false(켜짐)
 */
function readMuted(): boolean {
  try {
    return localStorage.getItem(NOTIFICATION_MUTED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

type NotificationStore = {
  /** 최근 것이 앞 */
  items: CollectionNotification[];
  /** 알림을 껐는지. 끄면 새 수거가 와도 토스트와 목록에 넣지 않는다. 새로고침해도 유지한다. */
  muted: boolean;
  setMuted: (muted: boolean) => void;
  /** SSE `collection` 이벤트로 받은 새 수거를 맨 앞에 넣는다. 이미 있는 id면 무시한다. */
  add: (item: Omit<CollectionNotification, "read">) => void;
  markRead: (id: number) => void;
  markAllRead: () => void;
  /** 초기 상태로 되돌린다. 테스트에서 쓴다. */
  reset: () => void;
};

/**
 * 헤더 알림 목록. 서버에 알림 API가 없어서 이 탭이 열려 있는 동안 받은 새 수거만 기억한다(새로고침하면 비워진다).
 *
 * @example
 * const unread = useNotificationStore(selectUnreadCount);
 */
export const useNotificationStore = create<NotificationStore>()((set) => ({
  items: [],
  muted: readMuted(),
  setMuted: (muted) => {
    try {
      localStorage.setItem(NOTIFICATION_MUTED_STORAGE_KEY, String(muted));
    } catch {
      // 저장소를 쓸 수 없으면 이번 방문 동안만 유지한다.
    }
    set({ muted });
  },
  add: (item) =>
    set((current) =>
      current.items.some((existing) => existing.id === item.id)
        ? current
        : {
            items: [{ ...item, read: false }, ...current.items].slice(
              0,
              MAX_NOTIFICATIONS,
            ),
          },
    ),
  markRead: (id) =>
    set((current) => ({
      items: current.items.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      ),
    })),
  markAllRead: () =>
    set((current) => ({
      items: current.items.map((item) => ({ ...item, read: true })),
    })),
  reset: () => set({ items: [], muted: false }),
}));

/** 아직 확인하지 않은 알림 수 */
export function selectUnreadCount(state: {
  items: CollectionNotification[];
}): number {
  return state.items.filter((item) => !item.read).length;
}

/**
 * 알림을 눌렀을 때 갈 주소. 통계 화면의 수거 기록에서 해당 기록을 연다.
 * 통계 화면(2단계)이 `collection` 검색 파라미터로 상세를 연다.
 */
export function collectionRecordPath(id: number): string {
  return `/stats?collection=${id}`;
}
