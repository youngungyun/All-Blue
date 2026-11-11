import { Play, Square } from "lucide-react";
import { useState } from "react";
import {
  useMockSimulation,
  useStartMockSimulation,
  useStopMockSimulation,
} from "../../api/mockSimulation";
import type {
  MockCollectionInterval,
  MockSimulationResponse,
} from "../../api/mockSimulation";
import Card from "../../components/Card";
import ErrorState from "../../components/ErrorState";
import LoadingState from "../../components/LoadingState";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { useNow } from "../../hooks/useNow";
import { cn } from "../../lib/cn";
import { formatCount, formatDurationTwoUnits } from "../../lib/format";
import { toEpochMs } from "../../lib/time";

/** 간격 선택 버튼. 순서는 `MOCK_COLLECTION_INTERVALS`와 같다. */
const INTERVAL_OPTIONS: readonly {
  value: MockCollectionInterval;
  label: string;
}[] = [
  { value: "fast", label: "빠르게 10초" },
  { value: "normal", label: "보통 30초" },
  { value: "slow", label: "느리게 1분" },
];

/**
 * 목 데이터 생성 켜기·끄기. 버튼 하나를 누르면 시작하고, 다시 누르면 멈춘다.
 *
 * 수거 간격은 멈춘 동안만 고를 수 있다. 바꾸면 만든 개수와 자동 정지 시각이 처음부터 다시 시작되어 시연 중에 어색하므로 실행 중에는 잠근다.
 */
export default function MockSimulationCard() {
  const simulation = useMockSimulation();
  const start = useStartMockSimulation();
  const stop = useStopMockSimulation();
  const [chosen, setChosen] = useState<MockCollectionInterval>("normal");

  const running = simulation.data?.running === true;
  // 실행 중이면 서버가 쓰는 간격을 보여 준다(다른 탭에서 바꿨을 수도 있다).
  const interval = running
    ? (simulation.data?.collection_interval ?? chosen)
    : chosen;
  const busy = start.isPending || stop.isPending;

  const toggle = () => {
    if (running) {
      stop.mutate();
    } else {
      start.mutate(interval);
    }
  };

  return (
    <Card title="목 데이터 생성">
      {simulation.isPending ? (
        <LoadingState />
      ) : simulation.isError ? (
        <ErrorState
          onRetry={() => void simulation.refetch()}
          retrying={simulation.isFetching}
        />
      ) : (
        <>
          <p className="text-body text-fg-muted">
            로봇 대신 heartbeat(1초), 로봇 상태(0.5초), 수거 기록을 만들어
            넣습니다. 대시보드는 실제 로봇 데이터와 똑같이 갱신됩니다.
          </p>
          <div className="flex flex-col gap-2">
            <span className="text-label font-bold text-fg">수거 기록 간격</span>
            <SegmentedControl
              label="수거 기록 간격"
              value={interval}
              options={INTERVAL_OPTIONS}
              onChange={setChosen}
              disabled={running}
              className="self-start"
            />
            {running && (
              <p className="text-label text-fg-muted">
                생성 중에는 바꿀 수 없습니다. 정지한 뒤 바꿔 주세요.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              aria-pressed={running}
              onClick={toggle}
              disabled={busy}
              className={cn(
                // 올리면 색이 바뀌고, 누르는 동안 살짝 작아져 눌린 느낌을 준다.
                "inline-flex h-12 cursor-pointer items-center gap-2 rounded-control px-6 text-title font-bold transition-[color,background-color,opacity,scale] duration-150 ease-standard disabled:cursor-not-allowed disabled:opacity-60 motion-safe:enabled:active:scale-[0.97]",
                running
                  ? "border border-bad bg-bad-subtle text-bad enabled:hover:bg-bad/20 enabled:active:bg-bad/30"
                  : "bg-inverse text-inverse-fg enabled:hover:opacity-85 enabled:active:opacity-75",
              )}
            >
              {running ? (
                <Square aria-hidden="true" className="size-5" />
              ) : (
                <Play aria-hidden="true" className="size-5" />
              )}
              {running ? "목 데이터 정지" : "목 데이터 시작"}
            </button>
            {(start.isError || stop.isError) && (
              <p role="alert" className="text-body text-bad">
                {stop.isError
                  ? "정지하지 못했습니다. 다시 눌러 주세요."
                  : "시작하지 못했습니다. 다시 눌러 주세요."}
              </p>
            )}
          </div>
          {running && <RunningView status={simulation.data} />}
        </>
      )}
    </Card>
  );
}

/** 실행 중 상태: 남은 시간, 만든 개수 */
function RunningView({ status }: { status: MockSimulationResponse }) {
  const now = useNow(1_000);
  const remainingMs =
    status.ends_at === null ? -1 : toEpochMs(status.ends_at) - now.getTime();

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-body tablet:grid-cols-4">
      <Metric
        name="자동 정지까지"
        value={formatDurationTwoUnits(Math.max(remainingMs, 0))}
      />
      <Metric name="heartbeat" value={formatCount(status.counts.heartbeat)} />
      <Metric name="로봇 상태" value={formatCount(status.counts.state)} />
      <Metric name="수거 기록" value={formatCount(status.counts.collection)} />
    </dl>
  );
}

function Metric({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-label text-fg-muted">{name}</dt>
      <dd className="font-bold text-fg tabular-nums">{value}</dd>
    </div>
  );
}
