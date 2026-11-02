import { useEffect, useState } from "react";

/**
 * `intervalMs`마다 현재 시각을 새로 돌려준다. 이 훅을 쓰는 컴포넌트만 리렌더된다.
 *
 * @param intervalMs 갱신 간격(ms)
 */
export function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
