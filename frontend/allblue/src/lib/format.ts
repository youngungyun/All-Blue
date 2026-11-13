const countFormat = new Intl.NumberFormat("ko-KR");

/**
 * 개수를 천 단위 쉼표로 표시한다.
 *
 * @example
 * formatCount(1234); // "1,234"
 */
export function formatCount(count: number): string {
  return countFormat.format(count);
}

/**
 * 0~1 비율을 백분율 숫자 소수 1자리로 표시한다. 단위(`%`)는 붙이지 않는다.
 *
 * @returns null이거나 숫자가 아니면 `"-"`
 * @example
 * formatRatioPercent(0.9954); // "99.5"
 */
export function formatRatioPercent(ratio: number | null): string {
  return ratio === null || !Number.isFinite(ratio)
    ? "-"
    : (ratio * 100).toFixed(1);
}

/**
 * 수심(m)을 소수 1자리로 표시한다.
 *
 * @returns null이거나 숫자가 아니면 `"-"`
 * @example
 * formatDepth(2.35); // "2.4 m"
 */
export function formatDepth(depthM: number | null): string {
  return depthM === null || !Number.isFinite(depthM)
    ? "-"
    : `${depthM.toFixed(1)} m`;
}

/**
 * 각도(도)를 소수 1자리로 표시한다. `-0.0°`는 `0.0°`로 바꾼다.
 *
 * @returns null이면 `"-"`
 */
export function formatDegrees(degrees: number | null): string {
  if (degrees === null || !Number.isFinite(degrees)) {
    return "-";
  }
  const rounded = degrees.toFixed(1);
  return `${rounded === "-0.0" ? "0.0" : rounded}°`;
}

/**
 * 걸린 시간(ms)을 `"1시간 54분"`처럼 표시한다. 1분 미만은 초, 1시간 미만은 분, 그 이상은 시간과 분.
 *
 * @returns 음수거나 숫자가 아니면 `"-"`
 * @example
 * formatDuration(2_580_000); // "43분"
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return "-";
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) {
    return `${seconds}초`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}분`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`;
}

/**
 * 이어진 시간(ms)을 최대 2개 단위로 표시한다. 1분 미만은 초, 1시간 미만은 분과 초, 그 이상은 시간과 분. 뒤 단위가 0이면 뺀다.
 * 타임라인의 구간처럼 짧은 차이도 구분해야 하는 곳에 쓴다.
 *
 * @returns 음수거나 숫자가 아니면 `"-"`
 * @example
 * formatDurationTwoUnits(2_592_000); // "43분 12초"
 */
export function formatDurationTwoUnits(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return "-";
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) {
    return `${seconds}초`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const restSeconds = seconds % 60;
    return restSeconds === 0 ? `${minutes}분` : `${minutes}분 ${restSeconds}초`;
  }
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes === 0 ? `${hours}시간` : `${hours}시간 ${restMinutes}분`;
}
