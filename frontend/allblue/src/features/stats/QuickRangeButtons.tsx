import { kstDateDaysAgo } from "../../lib/time";

type QuickRangeButtonsProps = {
  /** 지금 고른 시작일(`"yyyy-MM-dd"`, KST). 없으면 null */
  from: string | null;
  /** 지금 고른 끝일(`"yyyy-MM-dd"`, KST). 없으면 null */
  to: string | null;
  /** 버튼을 누르면 오늘(KST)까지의 기간으로 부른다. */
  onSelect: (range: { from: string; to: string }) => void;
};

/** 빠른 기간 버튼. `days`일 전부터 오늘까지(오늘 포함) */
const QUICK_RANGES = [
  { label: "오늘", days: 0 },
  { label: "1주", days: 6 },
  { label: "1달", days: 29 },
] as const;

/** 오늘·1주·1달 중 하나로 오늘(KST)까지의 기간을 한 번에 고르는 버튼 묶음. 지금 기간과 같은 버튼이 눌린 상태로 보인다. */
export default function QuickRangeButtons({
  from,
  to,
  onSelect,
}: QuickRangeButtonsProps) {
  const today = kstDateDaysAgo(0);

  return (
    <div
      role="group"
      aria-label="빠른 기간"
      className="inline-flex h-(--layout-control-height) items-center gap-1 rounded-control border border-border p-1"
    >
      {QUICK_RANGES.map((range) => {
        const start = kstDateDaysAgo(range.days);
        const active = from === start && to === today;
        return (
          <button
            key={range.label}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect({ from: start, to: today })}
            className="h-full cursor-pointer rounded-control px-3 text-label whitespace-nowrap text-fg-muted transition-colors duration-150 hover:text-fg aria-pressed:bg-inverse aria-pressed:font-bold aria-pressed:text-inverse-fg"
          >
            {range.label}
          </button>
        );
      })}
    </div>
  );
}
