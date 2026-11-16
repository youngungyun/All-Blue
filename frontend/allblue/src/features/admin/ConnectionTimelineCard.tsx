import { ZoomIn } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useConnectionTimeline } from "../../api/connections";
import type { ConnectionTimelineResponse } from "../../api/connections";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import { connectionRuns, segmentBars } from "../../lib/connectionTimeline";
import { toEpochMs } from "../../lib/time";
import { useStreamNoticeKeys } from "../../realtime/useStreamNoticeKeys";
import ConnectionHistoryTable from "./ConnectionHistoryTable";
import ConnectionTimelineDialog from "./ConnectionTimelineDialog";
import TimelineBar from "./TimelineBar";
import TimelineLegend from "./TimelineLegend";

/** 시간 축 눈금 간격(ms). 정시마다 찍는다. */
const TICK_STEP_MS = 60 * 60 * 1000;

/**
 * 최근 6시간 로봇 연결 상태 타임라인과 변경 이력. Figma 관리자 "연결 상태 타임라인"(67:2484)
 *
 * 막대는 한눈에 보는 용도라 이름만 붙이고, 자세한 내용은 아래 상태 이력 표가 글자로 전한다.
 * 6시간을 한 줄에 그려 짧은 구간이 잘 보이지 않으므로, 확대 버튼을 누르면 대화상자에 크게 보여 준다.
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
          // 데이터가 와도 아래 리플레이 카드가 밀리지 않도록 막대, 범례 줄, 이력 표(최대 높이)와 같은 높이로 둔다.
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 rounded-none" />
              <Skeleton className="h-16 tablet:h-9" />
            </div>
            <Skeleton className="h-96 rounded-card" />
          </div>
        }
      >
        {(data) => (
          <TimelineBody timeline={data} receivedAtMs={timeline.dataUpdatedAt} />
        )}
      </QueryBoundary>
    </Card>
  );
}

function TimelineBody({
  timeline,
  receivedAtMs,
}: {
  timeline: ConnectionTimelineResponse;
  receivedAtMs: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const bars = segmentBars(timeline);
  const runs = connectionRuns(timeline);
  // 이 화면을 보는 동안 SSE로 받은 상태 변경 시각. 가장 이른 것부터 뒤에 시작한 구간이 보는 중에 새로 생긴 것이다.
  // 처음 그린 데이터를 기준으로 삼으면, 캐시의 오래된 데이터를 먼저 그린 뒤 다시 받은 구간(들어오기 전에 생긴 것)까지 강조된다.
  // 맨 앞 구간은 창이 밀리며 시작 시각이 바뀌므로, id가 아니라 시각으로 비교한다.
  const receivedChanges = useStreamNoticeKeys((notice) =>
    notice.type === "connection" ? toEpochMs(notice.event.changed_at) : null,
  );
  const liveSinceMs =
    receivedChanges.size === 0 ? null : Math.min(...receivedChanges);
  const startMs = toEpochMs(timeline.window_start);
  const endMs = toEpochMs(timeline.window_end);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // 막대가 카드보다 넓으면 최근 시간이 보이도록 오른쪽 끝에서 시작한다.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      scroller.scrollLeft = scroller.scrollWidth;
    }
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {/* overflow-x만 주면 세로도 auto가 되어, 눈금 글자가 조금만 넘쳐도 세로 스크롤바가 생긴다. */}
        <div ref={scrollerRef} className="overflow-x-auto overflow-y-hidden">
          {/* 폭을 rem으로 잡아 브라우저를 확대하면 막대도 커지게 한다. 카드보다 넓어지면 좌우로 스크롤한다. */}
          <div className="flex min-w-240 flex-col gap-2">
            <TimelineBar
              bars={bars}
              tickStepMs={TICK_STEP_MS}
              startMs={startMs}
              endMs={endMs}
              receivedAtMs={receivedAtMs}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TimelineLegend />
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex h-(--layout-control-height) items-center gap-1.5 rounded-control border border-border px-3 text-label text-fg-muted transition-colors duration-150 hover:bg-surface-muted hover:text-fg"
          >
            <ZoomIn className="size-4" aria-hidden="true" />
            확대해서 보기
          </button>
        </div>
      </div>
      <ConnectionTimelineDialog
        timeline={timeline}
        receivedAtMs={receivedAtMs}
        open={expanded}
        onOpenChange={setExpanded}
      />
      {runs.length === 0 ? (
        <EmptyState message="최근 6시간 동안 연결 기록이 없습니다." />
      ) : (
        <ConnectionHistoryTable
          runs={runs}
          liveSinceMs={liveSinceMs}
          receivedAtMs={receivedAtMs}
        />
      )}
    </div>
  );
}
