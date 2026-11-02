import { createContext, use } from "react";

/** SSE 연결을 화면에서 다루는 동작 */
export type StreamControls = {
  /** 지금 연결을 닫고 새로 연다. */
  reconnect: () => void;
};

/** `StreamProvider` 밖(레이아웃 단독 테스트 등)에서는 아무 일도 하지 않는다. */
export const StreamContext = createContext<StreamControls>({
  reconnect: () => {
    // StreamProvider가 없으면 다시 열 연결도 없다.
  },
});

/** 끊김 배너의 "재연결 시도"에서 쓴다. */
export function useStreamControls(): StreamControls {
  return use(StreamContext);
}
