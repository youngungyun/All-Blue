import { useEffect, useEffectEvent, useState } from "react";
import { subscribeStreamNotice } from "./streamNotices";
import type { StreamNotice } from "./streamNotices";

/**
 * 화면에 들어온 뒤 받은 SSE 이벤트의 키 모음. 표의 새 줄 강조처럼 "이 화면을 보는 동안 생긴 것"만 고를 때 쓴다.
 *
 * 들어오기 전에 생긴 데이터는 REST로 받아도 여기에 없다. 그래서 오래된 갱신이 화면에 다시 들어올 때마다 강조되지 않는다.
 *
 * @param keyOf 이벤트에서 키를 뽑는다. 셀 이벤트가 아니면 `null`. 예: 수거 이벤트의 `id`
 * @returns 받은 순서대로 쌓인 키
 */
export function useStreamNoticeKeys<K>(
  keyOf: (notice: StreamNotice) => K | null,
): ReadonlySet<K> {
  const [keys, setKeys] = useState<ReadonlySet<K>>(() => new Set());
  // 렌더마다 새로 만든 keyOf를 받아도 다시 구독하지 않는다.
  const onNotice = useEffectEvent((notice: StreamNotice) => {
    const key = keyOf(notice);
    if (key !== null) {
      setKeys((current) =>
        current.has(key) ? current : new Set(current).add(key),
      );
    }
  });

  useEffect(() => subscribeStreamNotice(onNotice), []);

  return keys;
}
