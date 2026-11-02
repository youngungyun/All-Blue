import { TZDate } from "@date-fns/tz";
import { format, isValid } from "date-fns";
import { ko } from "date-fns/locale";

/** 표시 시간대. 서버 시각은 오프셋이 있어 브라우저 시간대와 상관없이 KST로 바꿔 표시한다. */
export const KST = "Asia/Seoul";

/**
 * ISO 8601 시각을 KST 기준 `"yyyy-MM-dd HH:mm:ss"`로 표시한다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstDateTime(iso: string): string {
  const date = new TZDate(iso, KST);
  return isValid(date) ? format(date, "yyyy-MM-dd HH:mm:ss.SSS") : "-";
}

/**
 * 날짜를 KST 기준 `"yyyy-MM-dd"`로 표시한다. 날짜 선택기에서 고른 값을 보여 줄 때 쓴다.
 *
 * @returns 유효하지 않은 날짜면 `"-"`
 */
export function formatKstDate(date: Date): string {
  const kstDate = new TZDate(date, KST);
  return isValid(kstDate) ? format(kstDate, "yyyy-MM-dd") : "-";
}

/**
 * ISO 8601 시각을 KST 기준 `"HH:mm:ss"`로 표시한다. 토스트, 끊김 배너의 "마지막 수신"에 쓴다.
 *
 * @returns 해석할 수 없으면 `"-"`
 */
export function formatKstTime(iso: string): string {
  const date = new TZDate(iso, KST);
  return isValid(date) ? format(date, "HH:mm:ss") : "-";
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
  const time = Date.parse(iso);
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
