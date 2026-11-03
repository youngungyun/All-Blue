import { cn } from "../lib/cn";
import type { StatusTone } from "../lib/labels";

type StatusBadgeProps = {
  tone: StatusTone;
  /** 배지 글자. 색만으로 구분하지 않도록 항상 쓴다. */
  label: string;
  /** true면 점이 심장 박동처럼 뛴다. 신호를 받고 있다는 표시라 정상 상태에만 쓴다. 기본값 false */
  beating?: boolean;
  className?: string;
};

const TONE_CLASS: Record<StatusTone, { badge: string; dot: string }> = {
  ok: { badge: "border-ok bg-ok-subtle", dot: "bg-ok" },
  warn: { badge: "border-warn bg-warn-subtle", dot: "bg-warn" },
  bad: { badge: "border-bad bg-bad-subtle", dot: "bg-bad" },
  unknown: { badge: "border-unknown bg-unknown-subtle", dot: "bg-unknown" },
};

/** 연결·스트리밍 상태 배지. Figma "상태 배지 컴포넌트"(2:4) */
export default function StatusBadge({
  tone,
  label,
  beating = false,
  className,
}: StatusBadgeProps) {
  const dot = TONE_CLASS[tone].dot;

  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-2 text-caption font-bold whitespace-nowrap text-fg",
        TONE_CLASS[tone].badge,
        className,
      )}
    >
      <span aria-hidden="true" className="relative size-2 shrink-0">
        {beating && (
          // 점에서 퍼져 나가며 사라지는 고리. 움직임 줄이기 설정이면 그리지 않는다.
          <span
            className={cn(
              "absolute inset-0 animate-heartbeat-ring rounded-full motion-reduce:hidden",
              dot,
            )}
          />
        )}
        <span
          className={cn(
            "absolute inset-0 rounded-full",
            dot,
            beating && "animate-heartbeat motion-reduce:animate-none",
          )}
        />
      </span>
      {label}
    </span>
  );
}
