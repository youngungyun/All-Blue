import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { ConnectionTimelineResponse } from "../../api/connections";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { useElapsedMs } from "../../hooks/useElapsedMs";
import { segmentBars } from "../../lib/connectionTimeline";
import { formatKstMonthDayTimeOfMs, toEpochMs } from "../../lib/time";
import TimelineBar from "./TimelineBar";
import TimelineLegend from "./TimelineLegend";

type ConnectionTimelineDialogProps = {
  timeline: ConnectionTimelineResponse;
  /** 데이터를 받은 시각(ms) */
  receivedAtMs: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * 한 화면에 보이는 시간 범위. 전체 6시간을 `FULL_WIDTH_REM`의 `factor`배로 그린다.
 * `tickStepMs`는 눈금 간격이다(1시간은 10분, 10분은 1분). 눈금은 정시·정분에 찍는다.
 */
const ZOOM_LEVELS = {
  "1h": { label: "1시간", factor: 6, tickStepMs: 10 * 60_000 },
  "10m": { label: "10분", factor: 36, tickStepMs: 60_000 },
};

/**
 * `factor`가 1일 때의 막대 폭(rem). 대화상자 폭에 맞춘 값이다.
 * %로 잡으면 브라우저를 확대해도 화면에 보이는 폭이 그대로라 막대가 커지지 않는다.
 */
const FULL_WIDTH_REM = 69;

type ZoomValue = keyof typeof ZOOM_LEVELS;

const ZOOM_OPTIONS: { value: ZoomValue; label: string }[] = [
  { value: "1h", label: ZOOM_LEVELS["1h"].label },
  { value: "10m", label: ZOOM_LEVELS["10m"].label },
];

/**
 * 연결 상태 타임라인을 크게 보여 주는 대화상자. 한 화면에 볼 시간 범위를 골라 짧은 구간도 구분할 수 있게 하고, 좌우로 스크롤한다.
 * 처음에는 1시간 범위로 최근 시간이 보이도록 오른쪽 끝에서 시작한다. 열려 있는 동안 SSE로 새 구간이 오면 함께 바뀐다.
 */
export default function ConnectionTimelineDialog({
  timeline,
  receivedAtMs,
  open,
  onOpenChange,
}: ConnectionTimelineDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-6xl max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-modal border border-border bg-surface p-5 shadow-popover data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-title font-bold text-fg">
              연결 상태 타임라인
            </Dialog.Title>
            <Dialog.Close
              aria-label="닫기"
              className="grid size-8 place-items-center rounded-control text-fg-muted transition-colors duration-150 hover:bg-surface-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-label text-fg-muted tabular-nums">
            <LiveWindowRange timeline={timeline} receivedAtMs={receivedAtMs} />.
            좌우로 스크롤하고, 구간에 마우스를 올리거나 꾹 누르면 기간을 볼 수
            있습니다.
          </Dialog.Description>
          <ExpandedBar timeline={timeline} receivedAtMs={receivedAtMs} />
          <TimelineLegend />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** 지금 막대에 보이는 시간 범위. 막대와 함께 1초마다 밀린다. */
function LiveWindowRange({
  timeline,
  receivedAtMs,
}: {
  timeline: ConnectionTimelineResponse;
  receivedAtMs: number;
}) {
  const elapsedMs = useElapsedMs(0, receivedAtMs);
  return (
    <>
      {formatKstMonthDayTimeOfMs(toEpochMs(timeline.window_start) + elapsedMs)}{" "}
      ~ {formatKstMonthDayTimeOfMs(toEpochMs(timeline.window_end) + elapsedMs)}
    </>
  );
}

function ExpandedBar({
  timeline,
  receivedAtMs,
}: {
  timeline: ConnectionTimelineResponse;
  receivedAtMs: number;
}) {
  const [zoom, setZoom] = useState<ZoomValue>("1h");
  const { factor, tickStepMs } = ZOOM_LEVELS[zoom];
  const startMs = toEpochMs(timeline.window_start);
  const endMs = toEpochMs(timeline.window_end);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // 보고 있는 가운데 지점의 비율. 1이면 오른쪽 끝(최근 시간)에서 시작한다.
  const center = useRef(1);

  const changeZoom = (next: ZoomValue) => {
    const scroller = scrollerRef.current;
    if (scroller) {
      // 오른쪽 끝(최근 시간)을 보고 있었으면 범위를 바꿔도 끝에 남는다.
      const distanceToEnd =
        scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft;
      center.current =
        distanceToEnd < 1
          ? 1
          : (scroller.scrollLeft + scroller.clientWidth / 2) /
            scroller.scrollWidth;
    }
    setZoom(next);
  };

  // 범위를 바꿔도 보던 시각이 가운데에 남게 한다. 새 구간이 와도 위치를 바꾸지 않는다.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      scroller.scrollLeft =
        center.current * scroller.scrollWidth - scroller.clientWidth / 2;
    }
  }, [zoom]);

  return (
    <>
      <SegmentedControl
        label="표시 범위"
        className="self-start"
        value={zoom}
        options={ZOOM_OPTIONS}
        onChange={changeZoom}
      />
      {/* overflow가 있으면 flex 항목이 내용보다 작아질 수 있다. 화면 높이가 낮아도(브라우저 확대) 줄어들지 않게 하고, 세로 스크롤은 대화상자가 맡는다. */}
      <div
        ref={scrollerRef}
        className="shrink-0 overflow-x-auto overflow-y-hidden pb-2"
      >
        <div
          className="flex flex-col gap-2"
          style={{ width: `${factor * FULL_WIDTH_REM}rem` }}
        >
          <TimelineBar
            bars={segmentBars(timeline)}
            tickStepMs={tickStepMs}
            startMs={startMs}
            endMs={endMs}
            receivedAtMs={receivedAtMs}
            barClassName="h-16"
          />
        </div>
      </div>
    </>
  );
}
