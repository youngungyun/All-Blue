import type { RcCommand, RobotState } from "../../api/robots";
import Card from "../../components/Card";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import Spinner from "../../components/Spinner";
import { useNow } from "../../hooks/useNow";
import { quaternionToEuler } from "../../lib/attitude";
import { cn } from "../../lib/cn";
import { formatDegrees } from "../../lib/format";
import { RC_COMMAND_CHIPS } from "../../lib/labels";
import { formatAgo } from "../../lib/time";
import { useRobotStateStore } from "../../stores/robotStateStore";
import AttitudeViewer from "../../components/AttitudeViewer";

type RobotStateCardProps = {
  className?: string;
};

/**
 * 현재 로봇 자세와 RC 명령. Figma 메인 "현재 로봇 상태"(67:356)
 *
 * SSE `state`(0.5초)를 store에서 받는다. 이 카드만 그 store를 구독해서 0.5초마다 이 카드만 다시 그린다.
 */
export default function RobotStateCard({ className }: RobotStateCardProps) {
  const latest = useRobotStateStore((state) => state.latest);

  return (
    <Card
      title="현재 로봇 상태"
      className={className}
      actions={latest && <MeasuredAgo ts={latest.ts} />}
    >
      {latest === null ? (
        <LoadingState
          label="로봇 상태를 기다리는 중…"
          className="flex-1"
          overlaySpinner={false}
          skeleton={
            <div className="flex flex-col gap-3">
              {/* 스피너는 화면 크기와 상관없이 자세 뷰어 자리 가운데에 둔다. */}
              <div className="relative">
                <Skeleton className="h-52 rounded-card" />
                <div className="absolute inset-0 grid place-items-center">
                  <Spinner />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton key={index} className="h-14" />
                ))}
              </div>
              <Skeleton className="h-8" />
            </div>
          }
        />
      ) : (
        <RobotStateBody state={latest} />
      )}
    </Card>
  );
}

/**
 * 로봇이 이 상태를 잰 시각이 얼마나 지났는지. 상태가 끊기면 숫자가 커져서 오래된 값인지 알 수 있다.
 * 1초마다 이 표시만 다시 그린다. 로봇과 브라우저 시계가 다르면 그만큼 어긋난다.
 */
function MeasuredAgo({ ts }: { ts: string }) {
  const now = useNow(1_000);
  return (
    <span className="text-caption text-fg-muted tabular-nums">
      <time dateTime={ts}>{formatAgo(ts, now.getTime())}</time>
    </span>
  );
}

function RobotStateBody({ state }: { state: RobotState }) {
  const euler = state.q === null ? null : quaternionToEuler(state.q);

  return (
    <div className="flex flex-col gap-3">
      <AttitudeViewer q={state.q} />
      <dl className="grid grid-cols-3 gap-2">
        <AngleTile label="roll" degrees={euler?.roll ?? null} />
        <AngleTile label="pitch" degrees={euler?.pitch ?? null} />
        <AngleTile label="yaw(방향)" degrees={euler?.yaw ?? null} />
      </dl>
      <RcCommandChips command={state.rc} />
    </div>
  );
}

function AngleTile({
  label,
  degrees,
}: {
  label: string;
  degrees: number | null;
}) {
  return (
    <div className="flex flex-col rounded-control border border-border px-3 py-2">
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-title font-bold text-fg tabular-nums">
        {formatDegrees(degrees)}
      </dd>
    </div>
  );
}

/** 현재 RC 명령. 지금 명령의 칩만 강조하고 `aria-current`로 알린다. */
function RcCommandChips({ command }: { command: RcCommand }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-label font-bold text-fg">
        현재 RC 명령
        {command === "no_signal" && (
          <span className="text-caption font-normal text-fg-muted">
            RC 신호 없음
          </span>
        )}
      </h3>
      <ul aria-label="RC 명령" className="flex flex-wrap gap-2">
        {RC_COMMAND_CHIPS.map((chip) => {
          const active = chip.command === command;
          return (
            <li
              key={chip.command}
              aria-current={active ? "true" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-label",
                active
                  ? "border-inverse bg-inverse font-bold text-inverse-fg"
                  : "border-border text-fg-muted",
              )}
            >
              {chip.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
