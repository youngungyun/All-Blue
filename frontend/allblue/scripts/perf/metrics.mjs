// 성능 측정 스크립트(measure.mjs, compare.mjs)가 같이 쓰는 지표 정의와 표시 형식.

/**
 * Lighthouse 결과에서 뽑는 지표.
 * `better`는 값이 어느 쪽일 때 좋은지(`low`는 작을수록, `high`는 클수록)이고, 비교에서 개선과 악화를 가린다.
 */
export const METRICS = [
  { key: "score", label: "성능 점수", unit: "score", better: "high" },
  {
    key: "fcp",
    label: "FCP",
    unit: "ms",
    better: "low",
    audit: "first-contentful-paint",
  },
  {
    key: "lcp",
    label: "LCP",
    unit: "ms",
    better: "low",
    audit: "largest-contentful-paint",
  },
  {
    key: "tbt",
    label: "TBT",
    unit: "ms",
    better: "low",
    audit: "total-blocking-time",
  },
  {
    key: "cls",
    label: "CLS",
    unit: "cls",
    better: "low",
    audit: "cumulative-layout-shift",
  },
  {
    key: "speedIndex",
    label: "Speed Index",
    unit: "ms",
    better: "low",
    audit: "speed-index",
  },
  {
    key: "tti",
    label: "TTI",
    unit: "ms",
    better: "low",
    audit: "interactive",
  },
  {
    key: "totalByteWeight",
    label: "전송량",
    unit: "bytes",
    better: "low",
    audit: "total-byte-weight",
  },
  {
    key: "mainThreadMs",
    label: "메인 스레드 작업",
    unit: "ms",
    better: "low",
    audit: "mainthread-work-breakdown",
  },
  {
    key: "bootupMs",
    label: "JS 실행 시간",
    unit: "ms",
    better: "low",
    audit: "bootup-time",
  },
  { key: "requests", label: "요청 수", unit: "count", better: "low" },
];

/** 지표 값을 사람이 읽는 글자로 바꾼다. 값이 없으면 `-` */
export function formatMetric(unit, value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  switch (unit) {
    case "ms":
      return `${Math.round(value).toLocaleString("en-US")}ms`;
    case "bytes":
      return formatBytes(value);
    case "cls":
      return value.toFixed(3);
    case "score":
    case "count":
      return String(Math.round(value));
    default:
      return String(value);
  }
}

/** 바이트를 KB(소수 1자리)로 표시한다. 1MB 이상이면 MB. */
export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return "-";
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(2)}MB`;
  }
  return `${(bytes / 1024).toFixed(1)}KB`;
}

/** 숫자 배열의 중앙값. 짝수 개면 가운데 두 값의 평균 */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}
