import type {
  ConnectionState,
  ConnectionTimelineResponse,
} from "../api/connections";
import { toEpochMs } from "./time";

/** 타임라인 막대에 그릴 구간. 위치와 폭은 전체 구간 대비 백분율이다. */
export type SegmentBar = {
  state: ConnectionState;
  start: string;
  /** 진행 중인 구간이면 구간 끝(`window_end`) */
  end: string;
  /** 지금도 이어지고 있는 구간인지 */
  ongoing: boolean;
  /** 이어진 시간(ms). 진행 중이면 창 끝(`window_end`)까지 */
  durationMs: number;
  leftPercent: number;
  widthPercent: number;
};

/** 한 상태가 이어진 구간. 같은 상태가 연달아 온 구간은 하나로 합친 것이다. */
export type ConnectionRun = {
  state: ConnectionState;
  /** 시작 (ISO 8601) */
  start: string;
  /** 끝 (ISO 8601). 지금도 이어지고 있으면 null */
  end: string | null;
  /** 이어진 시간(ms). 진행 중이면 창 끝(`window_end`)까지 */
  durationMs: number;
};

function clampPercent(value: number): number {
  return Math.min(Math.max(value, 0), 100);
}

/**
 * 타임라인 구간을 막대 위치로 바꾼다. 창 밖으로 나간 부분은 잘라 내고, 폭이 0인 구간은 뺀다.
 * 진행 중인 구간은 폭이 0이어도 남긴다. 방금 시작했을 뿐이고 시간이 지나면 늘어난다.
 */
export function segmentBars(
  timeline: ConnectionTimelineResponse,
): SegmentBar[] {
  const windowStart = toEpochMs(timeline.window_start);
  const windowEnd = toEpochMs(timeline.window_end);
  const span = windowEnd - windowStart;
  if (!(span > 0)) {
    return [];
  }
  return timeline.segments.flatMap((segment) => {
    const end = segment.end ?? timeline.window_end;
    const left = clampPercent(
      ((toEpochMs(segment.start) - windowStart) / span) * 100,
    );
    const right = clampPercent(((toEpochMs(end) - windowStart) / span) * 100);
    if (segment.end !== null && !(right > left)) {
      return [];
    }
    return [
      {
        state: segment.state,
        start: segment.start,
        end,
        ongoing: segment.end === null,
        durationMs: toEpochMs(end) - toEpochMs(segment.start),
        leftPercent: left,
        widthPercent: right - left,
      },
    ];
  });
}

/**
 * 같은 상태가 연달아 온 구간을 합쳐 상태별 구간 목록을 최신순으로 만든다. 연결 상태 이력 표에 쓴다.
 */
export function connectionRuns(
  timeline: ConnectionTimelineResponse,
): ConnectionRun[] {
  const runs: Omit<ConnectionRun, "durationMs">[] = [];
  for (const segment of timeline.segments) {
    const last = runs.at(-1);
    if (last && last.state === segment.state) {
      last.end = segment.end;
    } else {
      runs.push({
        state: segment.state,
        start: segment.start,
        end: segment.end,
      });
    }
  }
  return runs
    .map((run) => ({
      ...run,
      durationMs:
        toEpochMs(run.end ?? timeline.window_end) - toEpochMs(run.start),
    }))
    .reverse();
}

/**
 * 시각의 가로 위치(%). 시작이 0, 끝이 100이다.
 *
 * @returns 구간 길이가 0이면 0
 */
export function timePercent(
  timeMs: number,
  startMs: number,
  endMs: number,
): number {
  return endMs > startMs ? ((timeMs - startMs) / (endMs - startMs)) * 100 : 0;
}

/**
 * 구간 안의 정시·정분 눈금 시각(ms). 눈금 글자는 초를 쓰지 않으므로, 글자와 위치가 어긋나지 않게 딱 떨어지는 시각에만 찍는다.
 * KST 오프셋은 정시 단위라 1시간 이하 간격은 에포크 기준으로 나눠도 KST 정시·정분과 같다.
 *
 * @param stepMs 눈금 간격(ms). 1시간 이하
 */
export function alignedTicks(
  startMs: number,
  endMs: number,
  stepMs: number,
): number[] {
  const ticks: number[] = [];
  for (
    let tick = Math.ceil(startMs / stepMs) * stepMs;
    tick <= endMs;
    tick += stepMs
  ) {
    ticks.push(tick);
  }
  return ticks;
}

/**
 * 시작과 끝 사이를 같은 간격으로 나눈 눈금 시각(ms). 양 끝을 포함한다.
 *
 * @param count 눈금 수. 2 이상
 */
export function timeTicks(
  startMs: number,
  endMs: number,
  count: number,
): number[] {
  return Array.from(
    { length: count },
    (_, index) => startMs + ((endMs - startMs) * index) / (count - 1),
  );
}
