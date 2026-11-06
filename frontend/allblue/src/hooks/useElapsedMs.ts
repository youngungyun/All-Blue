import { useSyncExternalStore } from "react";

const TICK_MS = 1_000;

/** 구독자가 함께 보는 현재 시각. 여러 표시가 같은 값을 읽어 서로 다른 숫자를 보여 주지 않는다. */
let current = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (timer === undefined) {
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function getSnapshot(): number {
  // 구독자가 없을 때는 타이머가 멈춰 있다. 렌더 중에 값이 흔들리지 않게 초 단위로 맞춰 읽는다.
  if (listeners.size === 0) {
    current = Math.floor(Date.now() / TICK_MS) * TICK_MS;
  }
  return current;
}

/**
 * 서버가 알려 준 경과 시간에 받은 뒤 지난 시간을 더한 값(ms). 1초마다 늘어난다. 진행 중인 구간의 지속 시간에 쓴다.
 *
 * 화면에 나타난 시점이 아니라 데이터를 받은 시점부터 세고 타이머를 공유하므로, 늦게 열린 대화상자나 툴팁도 같은 값을 보여 준다.
 * 시작 시각과 브라우저 시계를 빼지 않으므로 서버와 브라우저 시계가 달라도 어긋나지 않는다.
 *
 * @param baseMs 데이터를 받았을 때의 경과 시간(ms)
 * @param receivedAtMs 데이터를 받은 시각(ms). 쿼리의 `dataUpdatedAt`
 */
export function useElapsedMs(baseMs: number, receivedAtMs: number): number {
  const now = useSyncExternalStore(subscribe, getSnapshot);
  return baseMs + Math.max(now - receivedAtMs, 0);
}
