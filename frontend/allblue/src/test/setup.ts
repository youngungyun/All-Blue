import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "../mocks/server";
import { useConnectionStore } from "../stores/connectionStore";
import { useRobotStateStore } from "../stores/robotStateStore";
import { useToastStore } from "../stores/toastStore";

// jsdom에는 포인터 캡처가 없다. Radix Toast가 누를 때 확인한다.
if (typeof Element.prototype.hasPointerCapture !== "function") {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {
    // 캡처한 적이 없으므로 풀 것도 없다.
  };
}

// 핸들러가 없는 요청은 테스트 실패로 처리해 명세에 없는 호출을 바로 드러낸다.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  // store는 모듈 단위라 테스트 사이에 남는다.
  useRobotStateStore.getState().reset();
  useConnectionStore.getState().reset();
  useToastStore.getState().reset();
});
afterAll(() => server.close());
