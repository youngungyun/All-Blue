import { useState } from "react";
import { useConnectionTimeline } from "../../api/connections";
import type { ConnectionTimelineResponse } from "../../api/connections";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import SkeletonRows from "../../components/SkeletonRows";
import {
  connectionRuns,
  segmentBars,
  timeTicks,
} from "../../lib/connectionTimeline";
import { toEpochMs } from "../../lib/time";
import ConnectionHistoryTable from "./ConnectionHistoryTable";
import TimelineBar from "./TimelineBar";
import TimelineLegend from "./TimelineLegend";

/** 시간 축 눈금 수(양 끝 포함). 6시간을 1시간 간격으로 나눈다. */
const TICK_COUNT = 7;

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
      <QueryBoundary
        query={timeline}
        skeleton={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-6 rounded-none" />
            <Skeleton className="h-4 w-full" />
            <SkeletonRows count={4} className="h-10" />
          </div>
        }
      >
        {(data) => <TimelineBody timeline={data} />}
      </QueryBoundary>
    </Card>
  );
}

function TimelineBody({ timeline }: { timeline: ConnectionTimelineResponse }) {
  const bars = segmentBars(timeline);
  const runs = connectionRuns(timeline);
  // 처음 그릴 때 가장 늦게 시작한 구간. 이보다 뒤에 시작한 구간은 이 화면을 보는 동안 새로 생긴 것이다.
  // 맨 앞 구간은 창이 밀리며 시작 시각이 바뀌므로, id가 아니라 시각으로 비교한다.
  const [initialLatestStart] = useState(() =>
    Math.max(...runs.map((run) => toEpochMs(run.start)), 0),
  );
  const ticks = timeTicks(
    toEpochMs(timeline.window_start),
    toEpochMs(timeline.window_end),
    TICK_COUNT,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <TimelineBar bars={bars} ticks={ticks} />
        <TimelineLegend />
      </div>
      {runs.length === 0 ? (
        <EmptyState message="최근 6시간 동안 연결 기록이 없습니다." />
      ) : (
        <ConnectionHistoryTable
          runs={runs}
          initialLatestStart={initialLatestStart}
        />
      )}
    </div>
  );
}
