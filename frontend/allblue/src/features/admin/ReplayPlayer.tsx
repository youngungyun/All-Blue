import { useMemo, useRef } from "react";
import type { RobotState } from "../../api/robots";
import AttitudeViewer from "../../components/AttitudeViewer";
import { useStageHotkeys } from "../../hooks/useStageHotkeys";
import { timeTicks } from "../../lib/connectionTimeline";
import { rcLabel } from "../../lib/labels";
import { liveSampleIndexAt, replayGaps } from "../../lib/replay";
import { formatKstTimeOfMs, toEpochMs } from "../../lib/time";
import ReplayControls from "./ReplayControls";
import ReplayScrubber from "./ReplayScrubber";
import { useReplayPlayer } from "./useReplayPlayer";

type ReplayPlayerProps = {
  /** 시각(`ts`) 오름차순으로 받은 샘플. 한 개 이상이어야 한다. */
  samples: RobotState[];
};

/** 시간 축 눈금 수(양 끝 포함). 1시간을 10분 간격으로 나눈다. */
const TICK_COUNT = 7;

/**
 * 받은 샘플을 시간 순서대로 다시 재생한다. 위는 자세 3D 뷰어, 아래는 조작 줄과 재생 위치 슬라이더.
 * 영역을 누르거나 그 안에 포커스가 있으면 Space·K로 재생·정지한다.
 * 마지막 샘플보다 3초(`REPLAY_GAP_MS`) 넘게 지난 시각은 데이터가 없는 구간이라, 마지막 자세를 이어서 보여 주지 않고 "데이터 없음"과 `-`를 보여 준다.
 * 그런 구간은 재생 막대에도 빗금으로 표시한다.
 *
 * 재생 중에는 보여 줄 샘플이나 표시 초가 바뀔 때마다 다시 그려지므로, 샘플 전체에서 뽑는 값(시각 배열, 빈 구간, 눈금)은 샘플 목록이 바뀔 때만 계산한다.
 */
export default function ReplayPlayer({ samples }: ReplayPlayerProps) {
  const times = useMemo(
    () => samples.map((sample) => toEpochMs(sample.ts)),
    [samples],
  );
  const startMs = times[0] ?? 0;
  const endMs = times.at(-1) ?? startMs;
  const gaps = useMemo(() => replayGaps(times), [times]);
  const ticks = useMemo(
    () => timeTicks(startMs, endMs, TICK_COUNT),
    [startMs, endMs],
  );
  const player = useReplayPlayer(times);
  const stageRef = useRef<HTMLDivElement>(null);
  const playable = endMs > startMs;
  useStageHotkeys(stageRef, { onTogglePlay: playable ? player.toggle : null });
  const index = liveSampleIndexAt(times, player.time);
  const sample = index === -1 ? undefined : samples[index];

  return (
    <div ref={stageRef} className="flex flex-col gap-4">
      <AttitudeViewer
        angle={sample?.angle ?? null}
        emptyLabel={sample ? undefined : "데이터 없음"}
        className="h-72 desktop:h-96"
      >
        <span className="absolute top-2 right-3 inline-flex items-center gap-1.5 rounded-control bg-black/50 px-2 py-1 text-caption font-bold text-white tabular-nums">
          <span className="size-1.5 rounded-full bg-bad" />
          REPLAY {formatKstTimeOfMs(player.time)}
        </span>
      </AttitudeViewer>
      <ReplayControls
        playing={player.playing}
        playable={playable}
        onToggle={player.toggle}
        timeMs={player.time}
        depth={sample?.depth_m ?? null}
        rc={sample ? rcLabel(sample.rc) : null}
        speed={player.speed}
        onSpeedChange={player.setSpeed}
      />
      <ReplayScrubber
        startMs={startMs}
        endMs={endMs}
        timeMs={player.time}
        onSeek={player.seek}
        ticks={ticks}
        gaps={gaps}
        noData={!sample}
      />
    </div>
  );
}
