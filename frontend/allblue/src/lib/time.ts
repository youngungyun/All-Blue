import { TZDate } from "@date-fns/tz";
import { addDays, format, isValid } from "date-fns";
import { ko } from "date-fns/locale";

/** 표시 시간대. 서버 시각은 오프셋이 있어 브라우저 시간대와 상관없이 KST로 바꿔 표시한다. */
export const KST = "Asia/Seoul";

/** `"yyyy-MM-dd"` 형식의 날짜 문자열 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 시각을 KST로 바꿔 `pattern`으로 표시한다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
function formatKst(value: Date | number | string, pattern: string): string {
  const date =
    typeof value === "string"
      ? new TZDate(value, KST)
      : new TZDate(new Date(value), KST);
  return isValid(date) ? format(date, pattern) : "-";
}

/**
 * ISO 8601 시각을 에포크 밀리초로 바꾼다. 시각 비교나 막대 위치 계산처럼 숫자가 필요할 때 쓴다.
 *
 * @returns 해석할 수 없으면 `NaN`
 */
export function toEpochMs(iso: string): number {
  return Date.parse(iso);
}

/**
 * ISO 8601 시각을 KST 기준 `"yyyy-MM-dd HH:mm:ss.SSS"`로 표시한다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstDateTime(iso: string): string {
  return formatKst(iso, "yyyy-MM-dd HH:mm:ss.SSS");
}

/**
 * 날짜를 KST 기준 `"yyyy-MM-dd"`로 표시한다. 날짜 선택기에서 고른 값을 보여 줄 때 쓴다.
 *
 * @returns 유효하지 않은 날짜면 `"-"`
 */
export function formatKstDate(date: Date): string {
  return formatKst(date, "yyyy-MM-dd");
}

/**
 * ISO 8601 시각을 KST 기준 `"HH:mm:ss"`로 표시한다. 토스트, 끊김 배너의 "마지막 수신"에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstTime(iso: string): string {
  return formatKst(iso, "HH:mm:ss");
}

/**
 * 브라우저 현재 시각을 KST 기준 `"yyyy-MM-dd (EEE) HH:mm:ss"`로 표시한다. 헤더 시계에 쓴다.
 *
 * @example
 * formatKstClock(new Date("2026-10-18T15:00:00Z")); // "2026-10-19 (월) 00:00:00"
 */
export function formatKstClock(date: Date): string {
  return format(new TZDate(date, KST), "yyyy-MM-dd (EEE) HH:mm:ss", {
    locale: ko,
  });
}

/**
 * 측정 시각이 지금보다 얼마나 지났는지 `"3초 전"`처럼 표시한다. 1분부터는 `"2분 전"`.
 * 로봇·브라우저 시계가 조금 어긋나 미래 시각이 오면 `"방금"`으로 본다.
 *
 * @param iso 측정 시각(ISO 8601)
 * @param now 기준 시각(ms). 보통 `Date.now()`
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatAgo(iso: string, now: number): string {
  return formatAgoOfMs(toEpochMs(iso), now);
}

/**
 * 에포크 밀리초 시각이 지금보다 얼마나 지났는지 `formatAgo`와 같은 형식으로 표시한다. 리플레이 재생 위치처럼 이미 숫자인 시각에 쓴다.
 *
 * @param time 측정 시각(ms)
 * @param now 기준 시각(ms). 보통 `Date.now()`
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatAgoOfMs(time: number, now: number): string {
  if (Number.isNaN(time)) {
    return "-";
  }
  const seconds = Math.floor((now - time) / 1000);
  if (seconds < 1) {
    return "방금";
  }
  if (seconds < 60) {
    return `${seconds}초 전`;
  }
  return `${Math.floor(seconds / 60)}분 전`;
}

/**
 * ISO 8601 시각을 KST 기준 `"yyyy-MM-dd HH:mm:ss"`로 표시한다. 수거 기록 표·상세에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstSeconds(iso: string): string {
  return formatKst(iso, "yyyy-MM-dd HH:mm:ss");
}

/**
 * `"yyyy-MM-dd"` 날짜를 `"MM-dd"`로 줄인다. 차트·히트맵 축에 쓴다.
 * 날짜만 있는 값은 `new Date()`로 바꾸면 UTC 자정이 되므로 문자열로 다룬다.
 */
export function formatMonthDay(date: string): string {
  return DATE_ONLY.test(date) ? date.slice(5) : date;
}

/**
 * KST 날짜(`"yyyy-MM-dd"`) 하루의 시작·끝 시각. 수거 기록 기간 검색의 `from`/`to`로 쓴다.
 *
 * @returns 끝은 그날 23:59:59.999
 */
export function kstDayBounds(date: string): { start: string; end: string } {
  return {
    start: `${date}T00:00:00.000+09:00`,
    end: `${date}T23:59:59.999+09:00`,
  };
}

/**
 * KST 기준 오늘에서 `days`일 전 날짜(`"yyyy-MM-dd"`). 0이면 오늘이다. 빠른 기간 버튼에 쓴다.
 *
 * @param now 기준 시각. 기본값은 지금
 */
export function kstDateDaysAgo(days: number, now: Date = new Date()): string {
  return format(addDays(new TZDate(now, KST), -days), "yyyy-MM-dd");
}

/**
 * KST 날짜(`"yyyy-MM-dd"`)를 그날 KST 자정의 `Date`로 바꾼다. 날짜 선택기에 넘길 때 쓴다.
 *
 * @returns 형식이 틀리면 undefined
 */
export function kstDateToDate(date: string): Date | undefined {
  if (!DATE_ONLY.test(date)) {
    return undefined;
  }
  // 오프셋 없는 문자열은 실행 환경 시간대로 읽혀서(UTC인 CI에서 9시간 어긋남) KST 오프셋을 직접 붙인다. KST는 서머타임이 없다.
  const parsed = new Date(`${date}T00:00:00+09:00`);
  return isValid(parsed) ? parsed : undefined;
}

/**
 * ISO 8601 시각을 KST 기준 `"MM-dd HH:mm:ss"`로 표시한다. 연결 변경 이력, 마지막 끊김에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstMonthDayTime(iso: string): string {
  return formatKst(iso, "MM-dd HH:mm:ss");
}

/**
 * 에포크 밀리초를 KST 기준 `"MM-dd HH:mm:ss"`로 표시한다. 시간에 따라 밀리는 타임라인 범위에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstMonthDayTimeOfMs(ms: number): string {
  return formatKst(ms, "MM-dd HH:mm:ss");
}

/**
 * 에포크 밀리초를 KST 기준 `"HH:mm:ss"`로 표시한다. 리플레이 재생 위치에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstTimeOfMs(ms: number): string {
  return formatKst(ms, "HH:mm:ss");
}

/**
 * 에포크 밀리초를 KST 기준 `"HH:mm"`로 표시한다. 리플레이 시간 축에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstHourMinuteOfMs(ms: number): string {
  return formatKst(ms, "HH:mm");
}

/**
 * KST 기준 오늘 자정의 `Date`. 날짜 선택기에서 오늘 이후를 막을 때 쓴다.
 *
 * @param now 기준 시각. 기본값은 지금
 */
export function kstToday(now: Date = new Date()): Date {
  // 오늘 날짜는 항상 올바른 형식이라 undefined가 나오지 않는다.
  return kstDateToDate(formatKstDate(now)) ?? now;
}
