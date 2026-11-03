import type {
  ConnectionState,
  ConnectionTimelineResponse,
} from "../api/connections";

/** 타임라인 막대에 그릴 구간. 위치와 폭은 전체 구간 대비 백분율이다. */
export type SegmentBar = {
  state: ConnectionState;
  start: string;
  /** 진행 중인 구간이면 구간 끝(`window_end`) */
  end: string;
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
 */
export function segmentBars(
  timeline: ConnectionTimelineResponse,
): SegmentBar[] {
  const windowStart = Date.parse(timeline.window_start);
  const windowEnd = Date.parse(timeline.window_end);
  const span = windowEnd - windowStart;
  if (!(span > 0)) {
    return [];
  }
  return timeline.segments.flatMap((segment) => {
    const end = segment.end ?? timeline.window_end;
    const left = clampPercent(
      ((Date.parse(segment.start) - windowStart) / span) * 100,
    );
    const right = clampPercent(((Date.parse(end) - windowStart) / span) * 100);
    if (!(right > left)) {
      return [];
    }
    return [
      {
        state: segment.state,
        start: segment.start,
        end,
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
        Date.parse(run.end ?? timeline.window_end) - Date.parse(run.start),
    }))
    .reverse();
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
