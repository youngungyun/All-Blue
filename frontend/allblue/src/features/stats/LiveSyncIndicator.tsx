import { useConnectionStore } from "../../stores/connectionStore";

/**
 * "실시간 동기화 중" 표시. 서버 연결이 정상일 때만 보인다.
 * 서버 연결 상태를 이 표시만 구독해서, 상태가 바뀌어도 표를 가진 카드는 다시 그리지 않는다.
 */
export default function LiveSyncIndicator() {
  const server = useConnectionStore((state) => state.server);

  if (server !== "normal") {
    return null;
  }
  return (
    <span className="inline-flex items-center gap-2 text-caption text-fg-muted">
      {/* 헤더 연결 상태 배지와 같은 박동. 움직임 줄이기 설정이면 멈춘다. */}
      <span aria-hidden="true" className="relative size-2 shrink-0">
        <span className="absolute inset-0 animate-heartbeat-ring rounded-full bg-ok motion-reduce:hidden" />
        <span className="absolute inset-0 animate-heartbeat rounded-full bg-ok motion-reduce:animate-none" />
      </span>
      실시간 동기화 중
    </span>
  );
}
