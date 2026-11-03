import { Pause, Play, RotateCw } from "lucide-react";
import { useRef } from "react";
import { Slider } from "radix-ui";
import { useRobotReplay } from "../../api/robots";
import type { RcCommand, RobotState } from "../../api/robots";
import AttitudeViewer from "../../components/AttitudeViewer";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import Skeleton from "../../components/Skeleton";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { useNow } from "../../hooks/useNow";
import { useStageHotkeys } from "../../hooks/useStageHotkeys";
import { timeTicks } from "../../lib/connectionTimeline";
import { formatDepth } from "../../lib/format";
import { RC_COMMAND_CHIPS } from "../../lib/labels";
import { sampleIndexAt } from "../../lib/replay";
import {
  formatAgo,
  formatKstHourMinuteOfMs,
  formatKstTimeOfMs,
} from "../../lib/time";
import { useReplayPlayer } from "./useReplayPlayer";
import type { ReplaySpeed } from "./useReplayPlayer";

const SPEED_OPTIONS: { value: `${ReplaySpeed}`; label: string }[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
  { value: "4", label: "4×" },
  { value: "8", label: "8×" },
];

/** 시간 축 눈금 수(양 끝 포함). 1시간을 10분 간격으로 나눈다. */
const TICK_COUNT = 7;

/** 슬라이더 방향키 한 칸(ms) */
const SEEK_STEP_MS = 1000;

function rcLabel(rc: RcCommand): string {
  return (
    RC_COMMAND_CHIPS.find((chip) => chip.command === rc)?.label ??
    "RC 신호 없음"
  );
}

/**
 * 최근 1시간 로봇 자세·수심·RC 명령 리플레이. Figma 관리자 "로봇 이동 리플레이"(67:2484)
 *
 * 받은 샘플을 그대로 다시 재생한다. 재생 중에 구간이 바뀌지 않도록 새로고침 버튼을 눌러야 새로 받는다.
 * 리플레이 영역을 누르거나 그 안에 포커스가 있으면 Space·K로 재생·정지한다.
 */
export default function RobotReplayCard() {
  const replay = useRobotReplay();

  return (
    <Card
      title="로봇 이동 리플레이"
      actions={
        <>
          <span className="text-caption text-fg-muted">최근 1시간</span>
          <button
            type="button"
            onClick={() => void replay.refetch()}
            disabled={replay.isFetching}
            className="inline-flex h-(--layout-control-height) cursor-pointer items-center gap-1.5 rounded-control border border-border px-3 text-label text-fg-muted transition-colors duration-150 hover:bg-surface-muted hover:text-fg disabled:cursor-default disabled:opacity-60"
          >
            <RotateCw className="size-4" aria-hidden="true" />
            새로고침
          </button>
        </>
      }
    >
      {replay.isPending ? (
        <LoadingState
          skeleton={
            <div className="flex flex-col gap-4">
              <Skeleton className="h-72 rounded-card desktop:h-96" />
              <Skeleton className="h-11" />
              <Skeleton className="h-5" />
            </div>
          }
        />
      ) : replay.isError ? (
        <ErrorState
          error={replay.error}
          onRetry={() => void replay.refetch()}
          retrying={replay.isFetching}
        />
      ) : replay.data.samples.length === 0 ? (
        <EmptyState message="최근 1시간 동안 받은 로봇 상태가 없습니다." />
      ) : (
        // 새로 받으면 재생 위치를 처음으로 돌린다.
        <ReplayPlayer
          key={replay.dataUpdatedAt}
          samples={replay.data.samples}
        />
      )}
    </Card>
  );
}

function ReplayPlayer({ samples }: { samples: RobotState[] }) {
  const times = samples.map((sample) => Date.parse(sample.ts));
  const startMs = times[0] ?? 0;
  const endMs = times.at(-1) ?? startMs;
  const player = useReplayPlayer(startMs, endMs);
  const stageRef = useRef<HTMLDivElement>(null);
  const playable = endMs > startMs;
  useStageHotkeys(stageRef, { onTogglePlay: playable ? player.toggle : null });
  const now = useNow(1000);
  const sample = samples[sampleIndexAt(times, player.time)];
  const ticks = timeTicks(startMs, endMs, TICK_COUNT);
  const clock = formatKstTimeOfMs(player.time);

  return (
    <div ref={stageRef} className="flex flex-col gap-4">
      <AttitudeViewer q={sample?.q ?? null} className="h-72 desktop:h-96">
        <span className="absolute top-2 right-3 inline-flex items-center gap-1.5 rounded-control bg-black/50 px-2 py-1 text-caption font-bold text-white tabular-nums">
          <span className="size-1.5 rounded-full bg-bad" />
          REPLAY {clock}
        </span>
      </AttitudeViewer>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <button
          type="button"
          onClick={player.toggle}
          disabled={!playable}
          aria-label={player.playing ? "일시정지" : "재생"}
          aria-keyshortcuts="Space"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-white transition-colors duration-150 disabled:cursor-default disabled:opacity-50"
        >
          {player.playing ? (
            <Pause className="size-5" aria-hidden="true" />
          ) : (
            <Play className="size-5" aria-hidden="true" />
          )}
        </button>
        <div className="flex flex-col">
          <span className="text-title font-bold text-fg tabular-nums">
            {clock}
          </span>
          <span className="text-caption text-fg-muted">
            {formatAgo(new Date(player.time).toISOString(), now.getTime())}
          </span>
        </div>
        <dl className="flex gap-4 text-label">
          <div className="flex flex-col">
            <dt className="text-caption text-fg-muted">수심</dt>
            <dd className="tabular-nums">
              {formatDepth(sample?.depth_m ?? null)}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-caption text-fg-muted">RC 명령</dt>
            <dd>{sample ? rcLabel(sample.rc) : "-"}</dd>
          </div>
        </dl>
        <SegmentedControl
          label="재생 속도"
          className="ml-auto"
          value={`${player.speed}`}
          options={SPEED_OPTIONS}
          onChange={(value) => player.setSpeed(Number(value) as ReplaySpeed)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Slider.Root
          min={startMs}
          max={Math.max(endMs, startMs + 1)}
          step={SEEK_STEP_MS}
          value={[player.time]}
          onValueChange={([value]) => {
            if (value !== undefined) {
              player.seek(value);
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
            aria-valuetext={clock}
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
    </div>
  );
}
