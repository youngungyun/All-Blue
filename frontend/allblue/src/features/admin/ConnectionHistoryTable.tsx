import StatusBadge from "../../components/StatusBadge";
import { cn } from "../../lib/cn";
import type { ConnectionRun } from "../../lib/connectionTimeline";
import { formatDurationTwoUnits } from "../../lib/format";
import { ROBOT_CONNECTION_VIEW } from "../../lib/labels";
import { formatKstMonthDayTime, toEpochMs } from "../../lib/time";
import LiveDuration from "./LiveDuration";

type ConnectionHistoryTableProps = {
  /** 상태가 이어진 구간. 최신순 */
  runs: ConnectionRun[];
  /**
   * 이 화면을 보는 동안 처음 받은 상태 변경 시각(ms). 이때나 이후에 시작한 구간은 보는 중에 새로 생긴 것이라 강조한다.
   * 아직 받은 변경이 없으면 null이고, 어떤 구간도 강조하지 않는다.
   */
  liveSinceMs: number | null;
  /** 데이터를 받은 시각(ms). 진행 중인 상태의 지속 시간을 이어서 센다. */
  receivedAtMs: number;
};

/** 연결 상태 변경 이력 표. 상태, 지속 시간, 기간 순서로 보여 준다. 진행 중인 상태의 지속 시간은 실시간으로 늘어난다. */
export default function ConnectionHistoryTable({
  runs,
  liveSinceMs,
  receivedAtMs,
}: ConnectionHistoryTableProps) {
  return (
    <div className="max-h-96 overflow-y-auto rounded-card border border-border">
      <table className="w-full text-body">
        <caption className="sr-only">연결 상태 이력(최신순)</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">상태</th>
            <th scope="col">지속 시간</th>
            <th scope="col">기간</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => {
            const view = ROBOT_CONNECTION_VIEW[run.state];
            return (
              // 지속 시간이 줄 정가운데에 오도록 양쪽 칸을 같은 폭(1fr)으로 둔다.
              <tr
                key={run.start}
                className={cn(
                  "grid grid-cols-[1fr_auto_1fr] items-center border-b border-border last:border-b-0",
                  // 새로 생긴 구간은 강조색 배경으로 나타났다가 잠시 뒤 원래 배경으로 돌아온다(한 번만). 길이는 `index.css`의 토큰이 정한다.
                  liveSinceMs !== null &&
                    toEpochMs(run.start) >= liveSinceMs &&
                    "animate-highlight-fade",
                )}
              >
                <td className="py-2.5 pl-3 tablet:pl-4">
                  <StatusBadge tone={view.tone} label={view.label} />
                </td>
                <td className="px-2 py-2.5 text-center whitespace-nowrap text-fg-muted tabular-nums tablet:px-4">
                  {run.end === null ? (
                    <LiveDuration
                      baseMs={run.durationMs}
                      receivedAtMs={receivedAtMs}
                    />
                  ) : (
                    formatDurationTwoUnits(run.durationMs)
                  )}
                </td>
                {/* 오른쪽 끝 열이지만 줄마다 시작 위치가 맞도록 글자는 왼쪽 정렬. 모바일은 끝 시각을 다음 줄로 내린다. */}
                <td className="justify-self-end py-2.5 pr-3 text-left tabular-nums tablet:pr-4">
                  <span className="whitespace-nowrap">
                    {formatKstMonthDayTime(run.start)}
                  </span>
                  <span className="block whitespace-nowrap text-fg-muted tablet:inline">
                    {" ~ "}
                    {run.end === null
                      ? "진행 중"
                      : formatKstMonthDayTime(run.end)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
