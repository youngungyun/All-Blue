import { useNow } from "../../hooks/useNow";
import { formatKstClock } from "../../lib/time";

/** 헤더의 KST 현재 시각. 1초마다 이 컴포넌트만 다시 그린다. */
export default function HeaderClock() {
  const now = useNow(1_000);

  return (
    <time
      dateTime={now.toISOString()}
      className="text-body-lg whitespace-nowrap text-fg-muted tabular-nums"
    >
      {formatKstClock(now)}
    </time>
  );
}
