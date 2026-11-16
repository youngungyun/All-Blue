import { useEffect, useState } from "react";
import { formatCount } from "../lib/format";

type RollingNumberProps = {
  /** 숫자는 천 단위 쉼표로, 글자(`"96.7"`, `"43분"`)는 그대로 보여 준다. */
  value: number | string;
};

/** `index.css`의 `--animate-roll-out` 길이와 같다. 이 시간이 지나면 빠지는 숫자를 지운다. */
const ROLL_MS = 300;

/**
 * 값이 바뀌면 기존 숫자는 위로 빠지고 새 숫자가 아래에서 올라오는 숫자(300ms).
 * 처음 그릴 때는 움직이지 않는다. 움직임 줄이기 설정이면 `index.css`가 바로 바꾼다.
 * 스크린 리더에는 지금 숫자만 읽히게 빠지는 숫자는 숨긴다.
 */
export default function RollingNumber({ value }: RollingNumberProps) {
  const text = typeof value === "number" ? formatCount(value) : value;
  const [current, setCurrent] = useState(text);
  const [previous, setPrevious] = useState<string | null>(null);

  // 렌더 중에 이전 값을 기억한다(effect로 맞추지 않음).
  if (text !== current) {
    setPrevious(current);
    setCurrent(text);
  }

  // animationend는 브라우저마다 이벤트 이름이 달라, 애니메이션 길이만큼 기다렸다 지운다.
  useEffect(() => {
    if (previous === null) {
      return;
    }
    const timer = setTimeout(() => setPrevious(null), ROLL_MS);
    return () => clearTimeout(timer);
  }, [previous, current]);

  return (
    <span className="relative inline-flex overflow-hidden tabular-nums">
      {previous !== null && (
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-roll-out text-right"
        >
          {previous}
        </span>
      )}
      <span
        key={current}
        className={previous === null ? undefined : "animate-roll-in"}
      >
        {current}
      </span>
    </span>
  );
}
