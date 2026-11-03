import { useState } from "react";
import { useConnectionTimeline } from "../../api/connections";
import type {
  ConnectionState,
  ConnectionTimelineResponse,
} from "../../api/connections";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import StatusBadge from "../../components/StatusBadge";
import { cn } from "../../lib/cn";
import {
  connectionRuns,
  segmentBars,
  timeTicks,
} from "../../lib/connectionTimeline";
import { formatDuration } from "../../lib/format";
import { ROBOT_CONNECTION_VIEW } from "../../lib/labels";
import { formatKstHourMinuteOfMs, formatKstMonthDayTime } from "../../lib/time";

/** 상태 → 막대 색 */
const BAR_CLASS: Record<ConnectionState, string> = {
  normal: "bg-ok",
  delayed: "bg-warn",
  disconnected: "bg-bad",
  unknown: "bg-unknown",
};

const LEGEND: ConnectionState[] = [
  "normal",
  "delayed",
  "disconnected",
  "unknown",
];

/** 시간 축 눈금 수(양 끝 포함). 6시간을 1시간 간격으로 나눈다. */
const TICK_COUNT = 7;

/** 눈금 위치(%). 눈금은 같은 간격이다. */
function tickPercent(index: number): number {
  return (index / (TICK_COUNT - 1)) * 100;
}

/**
 * 최근 6시간 로봇 연결 상태 타임라인과 변경 이력. Figma 관리자 "연결 상태 타임라인"(67:2484)
 *
 * 막대는 한눈에 보는 용도라 이름만 붙이고, 자세한 내용은 아래 상태 이력 표가 글자로 전한다.
 */
export default function ConnectionTimelineCard() {
  const timeline = useConnectionTimeline();

  return (
    <Card
      title="연결 상태 타임라인"
      actions={<span className="text-caption text-fg-muted">최근 6시간</span>}
    >
      {timeline.isPending ? (
        <LoadingState
          skeleton={
            <div className="flex flex-col gap-3">
              <Skeleton className="h-6 rounded-none" />
              <Skeleton className="h-4 w-full" />
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-10" />
              ))}
            </div>
          }
        />
      ) : timeline.isError ? (
        <ErrorState
          error={timeline.error}
          onRetry={() => void timeline.refetch()}
          retrying={timeline.isFetching}
        />
      ) : (
        <TimelineBody timeline={timeline.data} />
      )}
    </Card>
  );
}

function TimelineBody({ timeline }: { timeline: ConnectionTimelineResponse }) {
  const bars = segmentBars(timeline);
  const runs = connectionRuns(timeline);
  // 처음 그릴 때 가장 늦게 시작한 구간. 이보다 뒤에 시작한 구간은 이 화면을 보는 동안 새로 생긴 것이다.
  // 맨 앞 구간은 창이 밀리며 시작 시각이 바뀌므로, id가 아니라 시각으로 비교한다.
  const [initialLatestStart] = useState(() =>
    Math.max(...runs.map((run) => Date.parse(run.start)), 0),
  );
  const ticks = timeTicks(
    Date.parse(timeline.window_start),
    Date.parse(timeline.window_end),
    TICK_COUNT,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div
          role="img"
          aria-label="로봇 연결 상태 막대. 자세한 내용은 아래 상태 이력에 있습니다."
          className="relative h-6 overflow-hidden bg-surface-muted"
        >
          {bars.map((bar) => (
            <span
              key={bar.start}
              title={`${ROBOT_CONNECTION_VIEW[bar.state].label} · ${formatKstMonthDayTime(bar.start)} ~ ${formatKstMonthDayTime(bar.end)}`}
              className={cn("absolute inset-y-0", BAR_CLASS[bar.state])}
              style={{
                left: `${bar.leftPercent}%`,
                width: `${bar.widthPercent}%`,
              }}
            />
          ))}
          {/* 1시간마다 세로 구분선. 양 끝은 막대 가장자리라 그리지 않는다. 색 막대 위에서도 보이게 페이지 배경색으로 긋는다. */}
          {ticks.slice(1, -1).map((tick, index) => (
            <span
              key={tick}
              className="absolute inset-y-0 w-px -translate-x-1/2 bg-page"
              style={{ left: `${tickPercent(index + 1)}%` }}
            />
          ))}
        </div>
        {/* 눈금 글자를 구분선과 같은 위치에 둔다. 양 끝 글자는 막대 가장자리에 맞춘다. */}
        <div
          aria-hidden="true"
          className="relative h-4 text-caption text-fg-muted tabular-nums"
        >
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className={cn(
                "absolute top-0 whitespace-nowrap",
                index === 0
                  ? "translate-x-0"
                  : index === ticks.length - 1
                    ? "-translate-x-full"
                    : "-translate-x-1/2",
              )}
              style={{ left: `${tickPercent(index)}%` }}
            >
              {formatKstHourMinuteOfMs(tick)}
            </span>
          ))}
        </div>
        <ul
          aria-label="범례"
          className="flex flex-wrap gap-x-4 gap-y-1 text-label text-fg-muted"
        >
          {LEGEND.map((state) => (
            <li key={state} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn("size-3 rounded-cell", BAR_CLASS[state])}
              />
              {ROBOT_CONNECTION_VIEW[state].label}
            </li>
          ))}
        </ul>
      </div>
      {runs.length === 0 ? (
        <EmptyState message="최근 6시간 동안 연결 기록이 없습니다." />
      ) : (
        <div className="max-h-96 overflow-y-auto rounded-card border border-border">
          <table className="w-full text-body">
            <caption className="sr-only">연결 상태 이력(최신순)</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">상태</th>
                <th scope="col">지속 시간</th>
                <th scope="col">기간</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => {
                const view = ROBOT_CONNECTION_VIEW[run.state];
                return (
                  // 지속 시간이 줄 정가운데에 오도록 양쪽 칸을 같은 폭(1fr)으로 둔다.
                  <tr
                    key={run.start}
                    className={cn(
                      "grid grid-cols-[1fr_auto_1fr] items-center border-b border-border last:border-b-0",
                      // 새로 생긴 구간은 강조색 배경으로 나타났다가 5초 동안 원래 배경으로 돌아온다(한 번만).
                      Date.parse(run.start) > initialLatestStart &&
                        "animate-highlight-fade",
                    )}
                  >
                    <td className="py-2.5 pl-3 tablet:pl-4">
                      <StatusBadge tone={view.tone} label={view.label} />
                    </td>
                    <td className="px-2 py-2.5 text-center whitespace-nowrap text-fg-muted tabular-nums tablet:px-4">
                      {formatDuration(run.durationMs)}
                    </td>
                    {/* 오른쪽 끝 열이지만 줄마다 시작 위치가 맞도록 글자는 왼쪽 정렬. 모바일은 끝 시각을 다음 줄로 내린다. */}
                    <td className="justify-self-end py-2.5 pr-3 text-left tabular-nums tablet:pr-4">
                      <span className="whitespace-nowrap">
                        {formatKstMonthDayTime(run.start)}
                      </span>
                      <span className="block whitespace-nowrap text-fg-muted tablet:inline">
                        {" ~ "}
                        {run.end === null
                          ? "진행 중"
                          : formatKstMonthDayTime(run.end)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
