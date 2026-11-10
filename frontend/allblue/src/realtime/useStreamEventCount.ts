import { useEffect, useEffectEvent, useState } from "react";
import { subscribeStreamNotice } from "./streamNotices";
import type { StreamNotice } from "./streamNotices";

/**
 * 화면에 들어온 뒤 받은 SSE 이벤트 수. 카드의 강조 애니메이션(`Card`의 `highlightCount`)에 넘기면 이벤트마다 처음부터 다시 돈다.
 *
 * 값의 변화가 아니라 이벤트를 센다. 그래서 오래전에 바뀐 값을 화면에 들어와 다시 받아도, 기간·종을 바꿔 다른 데이터를 봐도 돌지 않는다.
 *
 * @param accepts 셀 이벤트인지 고른다. 예: 수거 이벤트만, 지금 고른 종만
 */
export function useStreamEventCount(
  accepts: (notice: StreamNotice) => boolean,
): number {
  const [count, setCount] = useState(0);
  // 렌더마다 새로 만든 accepts를 받아도 다시 구독하지 않고, 이벤트가 올 때의 최신 조건으로 고른다.
  const onNotice = useEffectEvent((notice: StreamNotice) => {
    if (accepts(notice)) {
      setCount((current) => current + 1);
    }
  });

  useEffect(() => subscribeStreamNotice(onNotice), []);

  return count;
}
