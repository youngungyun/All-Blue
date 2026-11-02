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
