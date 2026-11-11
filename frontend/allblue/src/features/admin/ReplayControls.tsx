import { Pause, Play } from "lucide-react";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { useNow } from "../../hooks/useNow";
import { formatDepth } from "../../lib/format";
import { formatAgoOfMs, formatKstTimeOfMs } from "../../lib/time";
import type { ReplaySpeed } from "./useReplayPlayer";

type ReplayControlsProps = {
  /** 지금 재생 중인지 */
  playing: boolean;
  /** 재생할 구간이 있는지(샘플이 한 시점뿐이면 false) */
  playable: boolean;
  onToggle: () => void;
  /** 재생 위치(ms, 에포크) */
  timeMs: number;
  /** 재생 위치의 수심(m). 센서 이상이거나 데이터가 없는 시각이면 null */
  depth: number | null;
  /** 재생 위치의 RC 명령 이름. 데이터가 없는 시각이면 null */
  rc: string | null;
  speed: ReplaySpeed;
  onSpeedChange: (speed: ReplaySpeed) => void;
};

const SPEED_OPTIONS: { value: `${ReplaySpeed}`; label: string }[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
  { value: "4", label: "4×" },
  { value: "8", label: "8×" },
];

/**
 * 리플레이 조작 줄. 재생·정지, 재생 위치 시각과 몇 분 전인지, 그 시점의 수심·RC 명령, 재생 속도.
 * "몇 분 전" 표시는 1초마다 이 컴포넌트만 다시 그려 갱신한다.
 */
export default function ReplayControls({
  playing,
  playable,
  onToggle,
  timeMs,
  depth,
  rc,
  speed,
  onSpeedChange,
}: ReplayControlsProps) {
  const now = useNow(1000);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <button
        type="button"
        onClick={onToggle}
        disabled={!playable}
        aria-label={playing ? "일시정지" : "재생"}
        aria-keyshortcuts="Space"
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-white transition-colors duration-150 disabled:cursor-default disabled:opacity-50"
      >
        {playing ? (
          <Pause className="size-5" aria-hidden="true" />
        ) : (
          <Play className="size-5" aria-hidden="true" />
        )}
      </button>
      <div className="flex flex-col">
        <span className="text-title font-bold text-fg tabular-nums">
          {formatKstTimeOfMs(timeMs)}
        </span>
        <span className="text-caption text-fg-muted">
          {formatAgoOfMs(timeMs, now.getTime())}
        </span>
      </div>
      <dl className="flex gap-4 text-label">
        <div className="flex flex-col">
          <dt className="text-caption text-fg-muted">수심</dt>
          <dd className="tabular-nums">{formatDepth(depth)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-caption text-fg-muted">RC 명령</dt>
          <dd>{rc ?? "-"}</dd>
        </div>
      </dl>
      <SegmentedControl
        label="재생 속도"
        className="ml-auto"
        value={`${speed}`}
        options={SPEED_OPTIONS}
        onChange={(value) => onSpeedChange(Number(value) as ReplaySpeed)}
      />
    </div>
  );
}
