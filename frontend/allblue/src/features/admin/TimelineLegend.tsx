import { CONNECTION_STATES } from "../../api/connections";
import { cn } from "../../lib/cn";
import { ROBOT_CONNECTION_VIEW, TONE_DOT_CLASS } from "../../lib/labels";

/** 연결 상태 막대의 색 범례. 색만으로 구분하지 않도록 상태 이름을 함께 쓴다. */
export default function TimelineLegend() {
  return (
    <ul
      aria-label="범례"
      className="flex flex-wrap gap-x-4 gap-y-1 text-label text-fg-muted"
    >
      {CONNECTION_STATES.map((state) => (
        <li key={state} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "size-3 rounded-cell",
              TONE_DOT_CLASS[ROBOT_CONNECTION_VIEW[state].tone],
            )}
          />
          {ROBOT_CONNECTION_VIEW[state].label}
        </li>
      ))}
    </ul>
  );
}
