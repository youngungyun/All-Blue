/**
 * 받은 SSE 이벤트를 심전도처럼 그리기 위한 순수 계산. 그리기(canvas)는 화면 쪽 훅이 한다.
 *
 * 이벤트 하나가 파동(pulse) 하나다. 줄(lane)마다 같은 종류의 파동만 모아 그리고,
 * 시각 t의 선 높이는 그때 진행 중인 파동들의 높이를 더한 값이다. 이벤트가 없으면 기준선(0)에 머문다.
 */

/**
 * 파동 종류. `heartbeat`·`state`·`collection`은 각자 한 줄에 그리고,
 * `connection`(연결 상태 변경)은 모든 줄을 가로지르는 세로 표시로만 그린다.
 */
export type SignalKind = "heartbeat" | "state" | "collection" | "connection";

/** 파동을 그리는 줄의 종류 */
export type SignalLane = Exclude<SignalKind, "connection">;

/** 위에서부터 그리는 줄 순서와 이름 */
export const SIGNAL_LANES: readonly { kind: SignalLane; label: string }[] = [
  { kind: "heartbeat", label: "heartbeat" },
  { kind: "state", label: "로봇 상태" },
  { kind: "collection", label: "수거 기록" },
];

/** 받은 이벤트 하나 */
export type SignalPulse = {
  kind: SignalKind;
  /** 받은 시각(에포크 ms, 브라우저 시계) */
  at: number;
  /** 파동 위에 쓸 글자(예: 종 이름, 연결 상태). 없으면 쓰지 않는다. */
  label?: string;
};

/** 화면에 보이는 시간 폭(ms). 이보다 오래된 파동은 버린다. */
export const SIGNAL_WINDOW_MS = 12_000;

/** [경과 ms, 높이] 꼭짓점. 사이는 직선으로 잇는다. 높이는 위가 +, 줄 안에서 대략 -1~1 */
type Shape = readonly (readonly [number, number])[];

const SHAPES: Record<SignalKind, Shape> = {
  // 심전도의 QRS파처럼 짧고 날카로운 박동
  heartbeat: [
    [0, 0],
    [25, -0.2],
    [50, 0.9],
    [75, -0.3],
    [110, 0],
  ],
  // 0.5초마다 오는 작고 둥근 박동
  state: [
    [0, 0],
    [40, 0.3],
    [80, 0.5],
    [120, 0.3],
    [160, 0],
  ],
  // 큰 스파이크와 뒤따르는 T파
  collection: [
    [0, 0],
    [30, -0.15],
    [60, 1],
    [90, -0.35],
    [130, 0],
    [220, 0],
    [290, 0.25],
    [360, 0],
  ],
  // 줄에는 그리지 않는다. 세로 표시가 남아 있을 시간만 둔다.
  connection: [
    [0, 0],
    [100, 0],
  ],
};

/** 파동이 이어지는 시간(ms) */
export function pulseDuration(kind: SignalKind): number {
  const shape = SHAPES[kind];
  return shape[shape.length - 1][0];
}

/**
 * 파동이 시작된 뒤 `elapsedMs`가 지났을 때의 높이.
 *
 * @returns 시작 전이거나 끝난 뒤면 0
 */
export function pulseHeight(kind: SignalKind, elapsedMs: number): number {
  const shape = SHAPES[kind];
  if (elapsedMs <= 0 || elapsedMs >= pulseDuration(kind)) {
    return 0;
  }
  for (let i = 1; i < shape.length; i++) {
    const [x1, y1] = shape[i];
    if (elapsedMs <= x1) {
      const [x0, y0] = shape[i - 1];
      return y0 + ((y1 - y0) * (elapsedMs - x0)) / (x1 - x0);
    }
  }
  return 0;
}

/**
 * 줄 `lane`을 그릴 시각 목록(오름차순, 중복 없음). 일정 간격의 시각에 파동 꼭짓점 시각을 더한다.
 * 간격만으로 그리면 좁은 봉우리(heartbeat 50ms)를 건너뛰어 높이가 들쭉날쭉해지기 때문이다.
 *
 * @param from 그릴 범위 시작(에포크 ms)
 * @param to 그릴 범위 끝(에포크 ms)
 * @param stepMs 일정 간격(ms). 0보다 커야 한다.
 */
export function laneSampleTimes(
  pulses: readonly SignalPulse[],
  lane: SignalLane,
  from: number,
  to: number,
  stepMs: number,
): number[] {
  const times: number[] = [];
  for (let at = from; at < to; at += stepMs) {
    times.push(at);
  }
  times.push(to);
  for (const pulse of pulses) {
    if (pulse.kind !== lane) {
      continue;
    }
    for (const [elapsed] of SHAPES[lane]) {
      const at = pulse.at + elapsed;
      if (at > from && at < to) {
        times.push(at);
      }
    }
  }
  return [...new Set(times)].sort((a, b) => a - b);
}

/** 줄 `lane`의 시각 `at` 선 높이. 다른 종류의 파동은 무시하고, 겹친 파동은 더한다. */
export function signalHeight(
  pulses: readonly SignalPulse[],
  lane: SignalLane,
  at: number,
): number {
  let height = 0;
  for (const pulse of pulses) {
    if (pulse.kind === lane) {
      height += pulseHeight(pulse.kind, at - pulse.at);
    }
  }
  return height;
}

/**
 * 화면 밖으로 밀려난 파동을 버린다.
 *
 * @returns `now - SIGNAL_WINDOW_MS`보다 늦게 끝나는 파동만 남긴 새 배열
 */
export function prunePulses(
  pulses: readonly SignalPulse[],
  now: number,
): SignalPulse[] {
  const from = now - SIGNAL_WINDOW_MS;
  return pulses.filter((pulse) => pulse.at + pulseDuration(pulse.kind) >= from);
}
