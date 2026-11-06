import { useState } from "react";

/**
 * 값이 바뀐 횟수. 카드의 강조 애니메이션(`Card`의 `highlightCount`)에 넘기면 바뀔 때마다 처음부터 다시 돈다.
 *
 * 처음 값을 받을 때와 `scope`가 바뀔 때(사용자가 기간·종을 바꿔 다른 데이터를 볼 때)는 세지 않는다. 새 데이터가 온 것이 아니기 때문이다.
 *
 * @param value 지켜볼 값. 아직 없으면 undefined
 * @param options.scope 지금 보는 데이터의 조건. 예: `"7d"`
 * @param options.isChanged 바뀐 것으로 볼 조건. 기본값은 값이 다를 때
 */
export function useChangeCount<T>(
  value: T | undefined,
  {
    scope,
    isChanged = (previous, next) => previous !== next,
  }: {
    scope?: string;
    isChanged?: (previous: T, next: T) => boolean;
  } = {},
): number {
  const [seen, setSeen] = useState({ value, scope });
  const [count, setCount] = useState(0);

  // 렌더 중에 이전 값과 비교한다(effect로 맞추지 않음).
  if (value !== seen.value || scope !== seen.scope) {
    setSeen({ value, scope });
    if (
      scope === seen.scope &&
      value !== undefined &&
      seen.value !== undefined &&
      isChanged(seen.value, value)
    ) {
      setCount(count + 1);
    }
  }

  return count;
}

/** `useChangeCount`의 `isChanged`로 쓴다. 값이 늘 때만 바뀐 것으로 본다(자정·월요일에 합계가 줄어드는 것은 새 수거가 아니다). */
export function increased(previous: number, next: number): boolean {
  return next > previous;
}
