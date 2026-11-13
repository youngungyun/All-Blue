import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "../mocks/server";
import { useConnectionStore } from "../stores/connectionStore";
import { useNotificationStore } from "../stores/notificationStore";
import { useRobotStateStore } from "../stores/robotStateStore";

// jsdom에는 포인터 캡처가 없다. sonner가 토스트를 누를 때(밀어서 닫기) 쓴다.
if (typeof Element.prototype.setPointerCapture !== "function") {
  Element.prototype.setPointerCapture = () => {
    // 캡처를 흉내 낼 필요는 없다.
  };
  Element.prototype.releasePointerCapture = () => {
    // 캡처한 적이 없으므로 풀 것도 없다.
  };
  Element.prototype.hasPointerCapture = () => false;
}

// jsdom은 영상 재생을 구현하지 않는다("Not implemented"). 재생 중 여부(`paused`)와 이벤트만 흉내 낸다.
// autoplay 영상처럼 처음에는 재생 중으로 둔다.
const mediaPaused = new WeakMap<HTMLMediaElement, boolean>();
Object.defineProperty(HTMLMediaElement.prototype, "paused", {
  configurable: true,
  get(this: HTMLMediaElement) {
    return mediaPaused.get(this) ?? false;
  },
});
HTMLMediaElement.prototype.play = function play() {
  mediaPaused.set(this, false);
  this.dispatchEvent(new Event("play"));
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function pause() {
  mediaPaused.set(this, true);
  this.dispatchEvent(new Event("pause"));
};

// jsdom에는 matchMedia가 없다. sonner(테마 "system")가 확인 없이 부른다. 모든 미디어 쿼리가 맞지 않는 것으로 둔다.
if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) satisfies MediaQueryList;
}

// jsdom에는 ResizeObserver가 없다. Recharts ResponsiveContainer가 크기를 잴 때 쓴다. 크기 변화는 알리지 않는다.
if (typeof globalThis.ResizeObserver !== "function") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// jsdom은 canvas 그리기를 구현하지 않아 getContext가 "Not implemented" 오류를 남긴다. 그릴 수 없는 환경(null)으로 둔다.
HTMLCanvasElement.prototype.getContext = () => null;

// 핸들러가 없는 요청은 테스트 실패로 처리해 명세에 없는 호출을 바로 드러낸다.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  // store는 모듈 단위라 테스트 사이에 남는다.
  useRobotStateStore.getState().reset();
  useConnectionStore.getState().reset();
  useNotificationStore.getState().reset();
});
afterAll(() => server.close());
