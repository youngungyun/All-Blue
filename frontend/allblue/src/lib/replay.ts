/**
 * 재생 위치가 마지막 샘플보다 이 시간(ms)을 넘게 지나 있으면 그 시각에는 데이터가 없다고 본다.
 * 샘플은 0.5초마다 오지만 도착 간격이 흔들리므로 여유를 두고, 연결 상태가 "지연"이 되는 기준(3초)과 맞춘다.
 */
export const REPLAY_GAP_MS = 3_000;

/**
 * 재생 시각에 보여 줄 샘플 위치. 시각이 오름차순인 배열에서 `time` 이하인 마지막 샘플을 이진 탐색으로 찾는다.
 *
 * @param times 샘플 측정 시각(ms), 오름차순
 * @param time 재생 시각(ms)
 * @returns 첫 샘플보다 이르면 0, 샘플이 없으면 -1
 */
export function sampleIndexAt(times: readonly number[], time: number): number {
  if (times.length === 0) {
    return -1;
  }
  let low = 0;
  let high = times.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((times[middle] ?? Infinity) <= time) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
}

/** 데이터가 없는 구간. `start`는 포함하지 않고 `end`(다음 샘플 시각)부터 다시 데이터가 있다. */
export type ReplayGap = {
  /** 시작(ms, 에포크). 직전 샘플 시각 + {@link REPLAY_GAP_MS} */
  start: number;
  /** 끝(ms, 에포크). 다음 샘플 시각 */
  end: number;
};

/**
 * 재생 구간 안에서 데이터가 없는 구간을 모은다. {@link liveSampleIndexAt}이 -1을 돌려주는 시각과 같다.
 *
 * @param times 샘플 측정 시각(ms), 오름차순
 * @returns 시간 순서의 구간 목록. 샘플 간격이 모두 {@link REPLAY_GAP_MS} 이하면 빈 배열
 */
export function replayGaps(times: readonly number[]): ReplayGap[] {
  const gaps: ReplayGap[] = [];
  for (let i = 1; i < times.length; i++) {
    const previous = times[i - 1];
    const current = times[i];
    if (
      previous !== undefined &&
      current !== undefined &&
      current - previous > REPLAY_GAP_MS
    ) {
      gaps.push({ start: previous + REPLAY_GAP_MS, end: current });
    }
  }
  return gaps;
}

/**
 * 재생 시각에 실제로 받은 데이터가 있을 때만 그 샘플 위치를 준다.
 * 마지막 샘플이 {@link REPLAY_GAP_MS}보다 오래됐으면(로봇이 끊겼거나 데이터를 받지 못한 구간) 그 샘플을 이어서 보여 주지 않는다.
 *
 * @param times 샘플 측정 시각(ms), 오름차순
 * @param time 재생 시각(ms)
 * @returns 보여 줄 샘플 위치. 데이터가 없는 시각이거나 샘플이 없으면 -1
 */
export function liveSampleIndexAt(
  times: readonly number[],
  time: number,
): number {
  const index = sampleIndexAt(times, time);
  const sampleTime = times[index];
  if (sampleTime === undefined || time - sampleTime > REPLAY_GAP_MS) {
    return -1;
  }
  return index;
}
