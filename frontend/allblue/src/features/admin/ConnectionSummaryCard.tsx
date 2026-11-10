import type { ReactNode } from "react";
import { useConnectionSummary } from "../../api/connections";
import type { ConnectionSummaryResponse } from "../../api/connections";
import Card from "../../components/Card";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import SkeletonRows from "../../components/SkeletonRows";
import RollingNumber from "../../components/RollingNumber";
import StatusBadge from "../../components/StatusBadge";
import { useNow } from "../../hooks/useNow";
import { cn } from "../../lib/cn";
import { formatDuration, formatRatioPercent } from "../../lib/format";
import { formatKstMonthDayTime, toEpochMs } from "../../lib/time";
import { useStreamEventCount } from "../../realtime/useStreamEventCount";

/**
 * 최근 6시간 연결 상태 요약 지표 4개. Figma 관리자 "연결 상태 요약"(67:2484)
 * SSE `connection` 이벤트가 오면 쿼리가 무효화되어 다시 받고, 바뀐 숫자는 위로 올라가며 바뀐다(`RollingNumber`). 화면을 보는 중에 연결 이벤트가 오면 카드 배경도 잠시 강조된다.
 */
export default function ConnectionSummaryCard() {
  const summary = useConnectionSummary();
  const highlightCount = useStreamEventCount(
    (notice) => notice.type === "connection",
  );

  return (
    <Card
      title="연결 상태 요약"
      highlightCount={highlightCount}
      actions={<span className="text-caption text-fg-muted">최근 6시간</span>}
    >
      <QueryBoundary
        query={summary}
        skeleton={
          // 데이터가 와도 아래 카드가 밀리지 않도록 지표 칸과 같은 배치·높이로 둔다.
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
            <SkeletonRows
              count={2}
              className="h-20.5 rounded-card tablet:h-24.5 desktop:h-28.5"
            />
            <Skeleton className="col-span-2 h-20.5 rounded-card tablet:h-24.5 desktop:col-span-1 desktop:h-28.5" />
            <Skeleton className="col-span-2 h-25.5 rounded-card tablet:h-28.5 desktop:col-span-1" />
          </div>
        }
      >
        {(data) => <SummaryMetrics summary={data} />}
      </QueryBoundary>
    </Card>
  );
}

function SummaryMetrics({ summary }: { summary: ConnectionSummaryResponse }) {
  const uptime = formatRatioPercent(summary.uptime_ratio);

  return (
    <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
      <Metric label="가동률">
        <Value>
          <RollingNumber value={uptime} />
        </Value>
        {summary.uptime_ratio !== null && <Unit>%</Unit>}
      </Metric>
      <Metric label="끊김 횟수">
        <Value>
          <RollingNumber value={summary.disconnect_count} />
        </Value>
        <Unit>회</Unit>
      </Metric>
      <Metric label="평균 / 최대 끊김 시간" wide>
        {summary.disconnect_count === 0 ? (
          <Value>-</Value>
        ) : (
          <>
            <Value>
              <RollingNumber
                value={formatDuration(summary.avg_disconnect_ms)}
              />
            </Value>
            <Unit>/</Unit>
            <Value>
              <RollingNumber
                value={formatDuration(summary.max_disconnect_ms)}
              />
            </Value>
          </>
        )}
      </Metric>
      <Metric label="마지막 끊김" wide>
        <LastDisconnect last={summary.last_disconnect} />
      </Metric>
    </dl>
  );
}

function Metric({
  label,
  wide = false,
  children,
}: {
  label: string;
  /** 모바일(2열)에서 한 줄을 다 쓴다. 값이 길어 반 칸에서는 줄이 바뀐다. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-card border border-border p-3 tablet:p-4",
        wide && "col-span-2 desktop:col-span-1",
      )}
    >
      <dt className="text-label text-fg-muted">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1">{children}</dd>
    </div>
  );
}

function Value({ children }: { children: ReactNode }) {
  return (
    <span className="text-heading font-bold text-fg tabular-nums tablet:text-kpi">
      {children}
    </span>
  );
}

function Unit({ children }: { children: ReactNode }) {
  return (
    <span className="text-label text-fg-muted tablet:text-body">
      {children}
    </span>
  );
}

/** 마지막 끊김 시각과 지난 시간. 지금도 끊겨 있으면 배지로 알린다. */
function LastDisconnect({
  last,
}: {
  last: ConnectionSummaryResponse["last_disconnect"];
}) {
  // 1분 단위 표시라 30초마다 다시 그리면 충분하다.
  const now = useNow(30_000);

  if (last === null) {
    return (
      <span className="text-title font-bold text-fg-muted tablet:text-heading">
        없음
      </span>
    );
  }
  const elapsed = now.getTime() - toEpochMs(last.started_at);
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="text-title font-bold text-fg tabular-nums tablet:text-heading">
        {formatKstMonthDayTime(last.started_at)}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-label text-fg-muted">
        {last.ongoing ? (
          <>
            <StatusBadge tone="bad" label="끊김 중" beating />
            {formatDuration(elapsed)}째
          </>
        ) : (
          `${formatDuration(elapsed)} 전`
        )}
      </span>
    </span>
  );
}
