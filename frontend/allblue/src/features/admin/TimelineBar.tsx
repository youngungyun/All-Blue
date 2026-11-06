import { Tooltip } from "radix-ui";
import { memo } from "react";
import PressTooltip from "../../components/ui/PressTooltip";
import { useElapsedMs } from "../../hooks/useElapsedMs";
import { cn } from "../../lib/cn";
import { alignedTicks, timePercent } from "../../lib/connectionTimeline";
import type { SegmentBar } from "../../lib/connectionTimeline";
import { formatDurationTwoUnits } from "../../lib/format";
import { ROBOT_CONNECTION_VIEW, TONE_DOT_CLASS } from "../../lib/labels";
import { formatKstHourMinuteOfMs, formatKstMonthDayTime } from "../../lib/time";
import LiveDuration from "./LiveDuration";

type TimelineBarProps = {
  /** 막대로 그릴 구간 */
  bars: SegmentBar[];
  /** 시간 축 눈금 간격(ms). 눈금은 이 간격의 정시·정분에 찍는다. */
  tickStepMs: number;
  /** 데이터를 받았을 때 막대 왼쪽 끝 시각(ms) */
  startMs: number;
  /** 데이터를 받았을 때 막대 오른쪽 끝 시각(ms) */
  endMs: number;
  /** 데이터를 받은 시각(ms). 이때부터 지난 시간만큼 창을 밀고, 진행 중인 구간을 늘린다. */
  receivedAtMs: number;
  /** 막대의 높이 등 바깥 모양 */
  barClassName?: string;
};

/** 눈금 글자("00:00") 폭의 절반(rem). 글자 가운데가 막대 끝에서 이만큼은 떨어져야 글자가 밖으로 나가지 않는다. */
const TICK_LABEL_HALF_WIDTH_REM = 1.05;

/**
 * 눈금의 가로 위치를 정수 px로 맞춘 CSS 값.
 * 소수 px에 두면 브라우저가 픽셀에 맞추는 방향이 눈금마다 달라져, 선 굵기와 글자와의 간격이 들쭉날쭉해 보인다.
 */
function tickLeft(tick: number, startMs: number, endMs: number): string {
  return `round(${timePercent(tick, startMs, endMs)}%, 1px)`;
}

/**
 * 마우스를 올렸거나, 눌렀거나(포커스), 툴팁이 열린(꾹 누르는 중) 구간의 테두리.
 * 안쪽 테두리는 위아래까지 보이고, 바깥쪽 테두리는 1~2px짜리 좁은 구간도 알아볼 수 있게 한다. 옆 구간과 눈금보다 위에 그린다.
 */
const SEGMENT_ACTIVE_CLASS =
  "[&:is(:hover,:focus,[data-state$=open])]:z-10 [&:is(:hover,:focus,[data-state$=open])]:ring-1 [&:is(:hover,:focus,[data-state$=open])]:ring-fg [&:is(:hover,:focus,[data-state$=open])]:inset-ring-2 [&:is(:hover,:focus,[data-state$=open])]:inset-ring-fg";

/**
 * 연결 상태 막대와 시간 축 눈금. 구간에 마우스를 올리거나 구간을 꾹 누르면 테두리로 표시하고 상태, 기간, 지속 시간을 툴팁으로 보여 준다.
 * 막대는 한눈에 보는 용도라 이름만 붙이고, 자세한 내용은 같은 카드의 상태 이력 표가 글자로 전한다.
 *
 * 다음 데이터가 오기 전에도 1초마다 창을 왼쪽으로 밀고 진행 중인 구간을 그만큼 늘려, 항상 최근 시간까지 보여 준다.
 */
export default function TimelineBar({
  bars,
  tickStepMs,
  startMs,
  endMs,
  receivedAtMs,
  barClassName,
}: TimelineBarProps) {
  const elapsedMs = useElapsedMs(0, receivedAtMs);
  const liveStartMs = startMs + elapsedMs;
  const liveEndMs = endMs + elapsedMs;
  const shiftPercent = timePercent(liveStartMs, startMs, endMs);
  const ongoing = bars.find((bar) => bar.ongoing);
  const ticks = alignedTicks(liveStartMs, liveEndMs, tickStepMs);

  return (
    <>
      <div
        role="img"
        aria-label="로봇 연결 상태 막대. 자세한 내용은 아래 상태 이력에 있습니다."
        className={cn(
          "relative h-6 overflow-hidden bg-surface-muted",
          barClassName,
        )}
      >
        <Tooltip.Provider delayDuration={200} disableHoverableContent>
          {/* 끝난 구간은 이 층을 옮겨 함께 민다. transform은 쌓임 맥락을 만들어 강조한 구간이 눈금 아래로 깔리므로 left·right로 옮긴다. */}
          <div
            className="absolute inset-y-0"
            style={{ left: `${-shiftPercent}%`, right: `${shiftPercent}%` }}
          >
            <ClosedSegments bars={bars} receivedAtMs={receivedAtMs} />
            {ongoing && (
              <Segment
                bar={ongoing}
                widthPercent={ongoing.widthPercent + shiftPercent}
                receivedAtMs={receivedAtMs}
              />
            )}
          </div>
        </Tooltip.Provider>
        {/* 눈금마다 세로 구분선. 색 막대 위에서도 보이게 페이지 배경색으로 긋는다. */}
        {ticks.map((tick) => (
          <span
            key={tick}
            className="pointer-events-none absolute inset-y-0 w-px bg-page"
            style={{ left: tickLeft(tick, liveStartMs, liveEndMs) }}
          />
        ))}
      </div>
      {/* 눈금 글자를 구분선과 같은 위치에 둔다. 막대 끝에 붙은 글자만 밖으로 나가지 않을 만큼 안쪽으로 민다. 확대해 막대가 길어져도 민 거리는 같다. */}
      <div
        aria-hidden="true"
        className="relative h-4 text-caption text-fg-muted tabular-nums"
      >
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            style={{
              // 1px 선의 가운데(왼쪽 끝 + 0.5px)에 글자 가운데를 맞춘다.
              left: `clamp(${TICK_LABEL_HALF_WIDTH_REM}rem, calc(${tickLeft(tick, liveStartMs, liveEndMs)} + 0.5px), calc(100% - ${TICK_LABEL_HALF_WIDTH_REM}rem))`,
            }}
          >
            {formatKstHourMinuteOfMs(tick)}
          </span>
        ))}
      </div>
    </>
  );
}

/** 끝난 구간들. 위치가 변하지 않으므로, 구간이 많아도 1초마다 다시 그리지 않게 메모한다. */
const ClosedSegments = memo(function ClosedSegments({
  bars,
  receivedAtMs,
}: {
  bars: SegmentBar[];
  receivedAtMs: number;
}) {
  return bars
    .filter((bar) => !bar.ongoing)
    .map((bar) => (
      <Segment
        key={bar.start}
        bar={bar}
        widthPercent={bar.widthPercent}
        receivedAtMs={receivedAtMs}
      />
    ));
});

/** 구간 하나. 진행 중인 구간은 `widthPercent`가 시간에 따라 커진다. */
function Segment({
  bar,
  widthPercent,
  receivedAtMs,
}: {
  bar: SegmentBar;
  widthPercent: number;
  receivedAtMs: number;
}) {
  const title = `${ROBOT_CONNECTION_VIEW[bar.state].label} · ${segmentRange(bar)} · ${formatDurationTwoUnits(bar.durationMs)}`;
  return (
    <PressTooltip
      content={<SegmentTooltip bar={bar} receivedAtMs={receivedAtMs} />}
      side="top"
      // 그림자가 막대에 드리우면 그 구간만 위쪽 끝이 낮아 보인다.
      contentClassName="text-center shadow-none"
    >
      {/* 마우스·터치로 구간을 보는 막대다. 키보드와 스크린 리더는 아래 상태 이력 표를 쓴다. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        aria-label={title}
        className={cn(
          // 브라우저에 따라 버튼은 inset만으로 늘어나지 않으므로 높이를 직접 준다.
          "absolute top-0 block h-full cursor-default outline-none",
          SEGMENT_ACTIVE_CLASS,
          TONE_DOT_CLASS[ROBOT_CONNECTION_VIEW[bar.state].tone],
        )}
        style={{
          left: `${bar.leftPercent}%`,
          width: `${widthPercent}%`,
        }}
      />
    </PressTooltip>
  );
}

/** 구간의 기간 글자. 진행 중이면 끝 시각 대신 "진행 중" */
function segmentRange(bar: SegmentBar): string {
  return `${formatKstMonthDayTime(bar.start)} ~ ${bar.ongoing ? "진행 중" : formatKstMonthDayTime(bar.end)}`;
}

/** 구간 툴팁. 상태, 기간, 지속 시간을 한 줄씩 보여 준다. 진행 중인 구간은 열려 있는 동안 지속 시간이 늘어난다. */
function SegmentTooltip({
  bar,
  receivedAtMs,
}: {
  bar: SegmentBar;
  receivedAtMs: number;
}) {
  return (
    <>
      <span className="block font-bold">
        {ROBOT_CONNECTION_VIEW[bar.state].label}
      </span>
      <span className="block whitespace-nowrap tabular-nums">
        {segmentRange(bar)}
      </span>
      <span className="block tabular-nums">
        {bar.ongoing ? (
          <LiveDuration baseMs={bar.durationMs} receivedAtMs={receivedAtMs} />
        ) : (
          formatDurationTwoUnits(bar.durationMs)
        )}
      </span>
    </>
  );
}
