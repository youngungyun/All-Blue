import { create } from "zustand";

/**
 * 대시보드 ↔ 서버 연결 상태. SSE 이벤트를 마지막으로 받은 뒤 지난 시간으로 판단한다.
 * 로봇 ↔ 서버 연결은 서버 데이터라 쿼리 캐시(`useLatestConnection`)에 있다.
 */
export type ServerLink = "connecting" | "normal" | "delayed" | "disconnected";

type ConnectionStore = {
  server: ServerLink;
  /** 마지막으로 받은 ping의 서버 시각. 끊김 배너의 "마지막 수신"에 쓴다. */
  lastServerTime: string | null;
  setServer: (server: ServerLink) => void;
  receivePing: (serverTime: string) => void;
  /** 초기 상태로 되돌린다. 테스트에서 쓴다. */
  reset: () => void;
};

const initialState = {
  server: "connecting",
  lastServerTime: null,
} satisfies Partial<ConnectionStore>;

/** 헤더 서버 연결 배지와 서버 끊김 배너가 보는 store */
export const useConnectionStore = create<ConnectionStore>()((set) => ({
  ...initialState,
  setServer: (server) =>
    set((current) => (current.server === server ? current : { server })),
  receivePing: (serverTime) => set({ lastServerTime: serverTime }),
  reset: () => set(initialState),
}));
