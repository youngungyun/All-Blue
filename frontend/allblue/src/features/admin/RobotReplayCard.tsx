import { RotateCw } from "lucide-react";
import { useRobotReplay } from "../../api/robots";
import Card from "../../components/Card";
import EmptyState from "../../components/EmptyState";
import QueryBoundary from "../../components/QueryBoundary";
import Skeleton from "../../components/Skeleton";
import ReplayPlayer from "./ReplayPlayer";

/**
 * 최근 1시간 로봇 자세·수심·RC 명령 리플레이. Figma 관리자 "로봇 이동 리플레이"(67:2484)
 *
 * 받은 샘플을 그대로 다시 재생한다. 재생 중에 구간이 바뀌지 않도록 새로고침 버튼을 눌러야 새로 받는다.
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
      <QueryBoundary
        query={replay}
        skeleton={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-72 rounded-card desktop:h-96" />
            <Skeleton className="h-11" />
            <Skeleton className="h-5" />
          </div>
        }
      >
        {(data) =>
          data.samples.length === 0 ? (
            <EmptyState message="최근 1시간 동안 받은 로봇 상태가 없습니다." />
          ) : (
            // 새로 받으면 재생 위치를 처음으로 돌린다.
            <ReplayPlayer key={replay.dataUpdatedAt} samples={data.samples} />
          )
        }
      </QueryBoundary>
    </Card>
  );
}
