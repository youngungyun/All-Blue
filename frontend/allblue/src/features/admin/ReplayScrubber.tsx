import { Slider } from "radix-ui";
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
};

/** 슬라이더 방향키 한 칸(ms) */
const SEEK_STEP_MS = 1000;

/** 재생 위치 슬라이더와 시간 축 눈금. 슬라이더를 끌거나 방향키로 움직이면 그 시각으로 간다. */
export default function ReplayScrubber({
  startMs,
  endMs,
  timeMs,
  onSeek,
  ticks,
}: ReplayScrubberProps) {
  return (
    <div className="flex flex-col gap-2">
      <Slider.Root
        min={startMs}
        max={Math.max(endMs, startMs + 1)}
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
        <Slider.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-surface-muted">
          <Slider.Range className="absolute h-full bg-accent" />
        </Slider.Track>
        <Slider.Thumb
          aria-label="재생 위치"
          aria-valuetext={formatKstTimeOfMs(timeMs)}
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
