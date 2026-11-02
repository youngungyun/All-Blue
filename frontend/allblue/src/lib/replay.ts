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
