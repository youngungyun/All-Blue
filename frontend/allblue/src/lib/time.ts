import { TZDate } from "@date-fns/tz";
import { format, isValid } from "date-fns";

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
