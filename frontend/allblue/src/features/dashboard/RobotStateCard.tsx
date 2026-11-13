import { isApiErrorCode } from "../../api/client";
import { useLatestRobotState } from "../../api/robots";
import type { RcCommand, RobotState } from "../../api/robots";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import SkeletonRows from "../../components/SkeletonRows";
import { useNow } from "../../hooks/useNow";
import { quaternionToEuler } from "../../lib/attitude";
import { cn } from "../../lib/cn";
import { formatDegrees } from "../../lib/format";
import { RC_COMMAND_CHIPS } from "../../lib/labels";
import { formatAgo, toEpochMs } from "../../lib/time";
import { useRobotStateStore } from "../../stores/robotStateStore";
import AttitudeViewer from "../../components/AttitudeViewer";

type RobotStateCardProps = {
  className?: string;
};

/**
 * 현재 로봇 자세와 RC 명령. Figma 메인 "현재 로봇 상태"(67:356)
 *
 * 진입 시 REST(`/api/robots/latest`)로 마지막 저장 상태를 한 번 받고, 이후에는 SSE `state`(0.5초)를 store에서 받는다.
 * 둘 중 측정 시각이 늦은 쪽을 보여 준다. 이 카드만 그 store를 구독해서 0.5초마다 이 카드만 다시 그린다.
 */
export default function RobotStateCard({ className }: RobotStateCardProps) {
  const streamed = useRobotStateStore((state) => state.latest);
  const stored = useLatestRobotState();
  const latest = newerState(streamed, stored.data ?? null);

  return (
    <Card
      title="로봇 상태"
      className={className}
      actions={latest && <MeasuredAgo ts={latest.ts} />}
    >
      <div className="flex flex-col gap-3">
        {/* 자세 뷰어는 상태를 받기 전에도 둔다. 스피너는 3D 모델을 불러오는 동안에만 돌고, 값이 없으면 "자세 정보 없음"을 보여 준다. */}
        <AttitudeViewer q={latest?.q ?? null} />
        {latest !== null ? (
          <RobotStateDetails state={latest} />
        ) : stored.isError && !isApiErrorCode(stored.error, "NOT_FOUND") ? (
          <ErrorState
            onRetry={() => void stored.refetch()}
            retrying={stored.isFetching}
          />
        ) : stored.isError ? (
          <EmptyState message="저장된 로봇 상태가 없습니다." />
        ) : (
          <PendingStateDetails />
        )}
      </div>
    </Card>
  );
}

/** 측정 시각이 더 늦은 상태. 하나만 있으면 그것을, 둘 다 없으면 null을 돌려준다. */
function newerState(
  a: RobotState | null,
  b: RobotState | null,
): RobotState | null {
  if (a === null || b === null) {
    return a ?? b;
  }
  return toEpochMs(b.ts) > toEpochMs(a.ts) ? b : a;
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

/** 첫 로봇 상태를 받기 전의 각도·RC 명령 자리. 스켈레톤 위에서 스피너가 돈다. */
function PendingStateDetails() {
  return (
    <LoadingState
      label="로봇 상태를 기다리는 중…"
      skeleton={
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <SkeletonRows count={3} className="h-14" />
          </div>
          <Skeleton className="h-8" />
        </div>
      }
    />
  );
}

/** 자세 각도(roll·pitch·yaw)와 RC 명령 */
function RobotStateDetails({ state }: { state: RobotState }) {
  const euler = state.q === null ? null : quaternionToEuler(state.q);

  return (
    <>
      <dl className="grid grid-cols-3 gap-2">
        <AngleTile label="roll" degrees={euler?.roll ?? null} />
        <AngleTile label="pitch" degrees={euler?.pitch ?? null} />
        <AngleTile label="yaw(방향)" degrees={euler?.yaw ?? null} />
      </dl>
      <RcCommandChips command={state.rc} />
    </>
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

/**
 * 현재 RC 명령. 지금 명령의 칩만 강조하고 `aria-current`로 알린다.
 *
 * 명령이 바뀌면 강조색이 옮겨 가고(`transition-colors`), 새로 켜진 칩은 살짝 커졌다 돌아온다(`animate-chip-pop`).
 * 클래스가 새로 붙은 칩에서만 애니메이션이 돌기 때문에 같은 명령이 계속 와도(0.5초마다) 다시 돌지 않는다.
 */
function RcCommandChips({ command }: { command: RcCommand }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-label font-bold text-fg">
        RC 명령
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
                "rounded-full border px-3 py-1 text-label transition-colors duration-200 ease-standard",
                active
                  ? "animate-chip-pop border-inverse bg-inverse font-bold text-inverse-fg"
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
