import { Tooltip } from "radix-ui";
import PressTooltip from "../../components/ui/PressTooltip";
import { cn } from "../../lib/cn";
import { tickPercent } from "../../lib/connectionTimeline";
import type { SegmentBar } from "../../lib/connectionTimeline";
import { ROBOT_CONNECTION_VIEW, TONE_DOT_CLASS } from "../../lib/labels";
import { formatKstHourMinuteOfMs, formatKstMonthDayTime } from "../../lib/time";

type TimelineBarProps = {
  /** 막대로 그릴 구간 */
  bars: SegmentBar[];
  /** 시간 축 눈금(ms). 양 끝을 포함하고 같은 간격이다. */
  ticks: number[];
};

/**
 * 연결 상태 막대와 시간 축 눈금. 구간에 마우스를 올리거나 구간을 꾹 누르면 상태와 기간을 툴팁으로 보여 준다.
 * 막대는 한눈에 보는 용도라 이름만 붙이고, 자세한 내용은 같은 카드의 상태 이력 표가 글자로 전한다.
 */
export default function TimelineBar({ bars, ticks }: TimelineBarProps) {
  return (
    <>
      <div
        role="img"
        aria-label="로봇 연결 상태 막대. 자세한 내용은 아래 상태 이력에 있습니다."
        className="relative h-6 overflow-hidden bg-surface-muted"
      >
        <Tooltip.Provider delayDuration={200} disableHoverableContent>
          {bars.map((bar) => {
            const title = `${ROBOT_CONNECTION_VIEW[bar.state].label} · ${formatKstMonthDayTime(bar.start)} ~ ${formatKstMonthDayTime(bar.end)}`;
            return (
              <PressTooltip key={bar.start} content={title} side="top">
                {/* 마우스·터치로 구간을 보는 막대다. 키보드와 스크린 리더는 아래 상태 이력 표를 쓴다. */}
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  aria-label={title}
                  className={cn(
                    "absolute inset-y-0 block cursor-pointer",
                    TONE_DOT_CLASS[ROBOT_CONNECTION_VIEW[bar.state].tone],
                  )}
                  style={{
                    left: `${bar.leftPercent}%`,
                    width: `${bar.widthPercent}%`,
                  }}
                />
              </PressTooltip>
            );
          })}
        </Tooltip.Provider>
        {/* 1시간마다 세로 구분선. 양 끝은 막대 가장자리라 그리지 않는다. 색 막대 위에서도 보이게 페이지 배경색으로 긋는다. */}
        {ticks.slice(1, -1).map((tick, index) => (
          <span
            key={tick}
            className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-page"
            style={{ left: `${tickPercent(index + 1, ticks.length)}%` }}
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
            style={{ left: `${tickPercent(index, ticks.length)}%` }}
          >
            {formatKstHourMinuteOfMs(tick)}
          </span>
        ))}
      </div>
    </>
  );
}
