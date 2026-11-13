import { Slider } from "radix-ui";
import type { ReplayGap } from "../../lib/replay";
import { formatKstHourMinuteOfMs, formatKstTimeOfMs } from "../../lib/time";

type ReplayScrubberProps = {
  /** 재생 구간 시작(ms, 에포크) */
  startMs: number;
  /** 재생 구간 끝(ms, 에포크) */
  endMs: number;
  /** 재생 위치(ms, 에포크) */
  timeMs: number;
  /** 슬라이더를 움직이면 새 위치(ms)로 부른다. */
  onSeek: (timeMs: number) => void;
  /** 시간 축 눈금(ms, 에포크) */
  ticks: readonly number[];
  /** 데이터가 없는 구간. 막대에 빗금으로 표시한다. */
  gaps: readonly ReplayGap[];
  /** 재생 위치에 데이터가 없는지. 스크린 리더에 시각과 함께 알린다. */
  noData: boolean;
};

/** 슬라이더 방향키 한 칸(ms) */
const SEEK_STEP_MS = 1000;

/**
 * 재생 위치 슬라이더와 시간 축 눈금. 슬라이더를 끌거나 방향키로 움직이면 그 시각으로 간다.
 * 데이터가 없는 구간은 막대 위에 빗금으로 덮어, 재생한 부분(강조색)이어도 비어 있다는 것이 보이게 한다.
 */
export default function ReplayScrubber({
  startMs,
  endMs,
  timeMs,
  onSeek,
  ticks,
  gaps,
  noData,
}: ReplayScrubberProps) {
  const max = Math.max(endMs, startMs + 1);
  const percentOf = (ms: number) => ((ms - startMs) / (max - startMs)) * 100;

  return (
    <div className="flex flex-col gap-2">
      <Slider.Root
        min={startMs}
        max={max}
        step={SEEK_STEP_MS}
        value={[timeMs]}
        onValueChange={([value]) => {
          if (value !== undefined) {
            onSeek(value);
          }
        }}
        onPointerDown={(event) => {
          // Radix는 버튼을 가리지 않고 위치를 옮긴다. 왼쪽 버튼(터치·펜 포함)이 아니면 막는다.
          if (event.button !== 0) {
            event.preventDefault();
          }
        }}
        className="relative flex h-5 w-full touch-none items-center select-none"
      >
        {/* 빗금이 보이도록 막대를 조금 두껍게 둔다. */}
        <Slider.Track className="relative h-3 grow overflow-hidden rounded-full bg-surface-muted">
          <Slider.Range className="absolute h-full bg-accent" />
          {gaps.map((gap) => (
            <span
              key={gap.start}
              aria-hidden="true"
              data-testid="replay-gap"
              className="absolute inset-y-0 bg-surface-muted bg-[repeating-linear-gradient(135deg,var(--color-fg-muted)_0_1.5px,transparent_1.5px_5px)]"
              style={{
                left: `${percentOf(gap.start)}%`,
                width: `${percentOf(gap.end) - percentOf(gap.start)}%`,
              }}
            />
          ))}
        </Slider.Track>
        <Slider.Thumb
          aria-label="재생 위치"
          aria-valuetext={`${formatKstTimeOfMs(timeMs)}${noData ? " 데이터 없음" : ""}`}
          className="block size-4 cursor-pointer rounded-full border-2 border-surface bg-accent shadow-popover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </Slider.Root>
      <div
        aria-hidden="true"
        className="flex justify-between text-caption text-fg-muted tabular-nums"
      >
        {ticks.map((tick) => (
          <span key={tick}>{formatKstHourMinuteOfMs(tick)}</span>
        ))}
      </div>
    </div>
  );
}
