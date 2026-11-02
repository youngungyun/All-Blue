import { formatKstTime } from "../../lib/time";
import { useStreamControls } from "../../realtime/StreamContext";
import { useConnectionStore } from "../../stores/connectionStore";

/**
 * 서버 연결 신뢰성 경고 배너. Figma "섹션/신뢰성 경고 배너"(5:99), "상태 · 서버 연결 끊김"(67:8285)
 *
 * - 지연: 노란 배너. 보통 몇 초 안에 풀리므로 `status`로 조용히 알린다.
 * - 끊김: 빨간 배너. 화면 정보가 최신이 아닐 수 있으므로 `alert`로 알린다.
 */
export default function ServerAlertBanner() {
  const server = useConnectionStore((state) => state.server);
  const lastServerTime = useConnectionStore((state) => state.lastServerTime);
  const { reconnect } = useStreamControls();

  if (server === "delayed") {
    return (
      <div
        role="status"
        className="flex min-h-14 items-center gap-3 rounded-card border border-warn bg-warn-subtle px-4 py-3"
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-warn"
        />
        <p className="text-body text-fg">
          서버 응답이 지연되고 있습니다. 표시된 정보가 최신이 아닐 수 있습니다.
        </p>
      </div>
    );
  }

  if (server === "disconnected") {
    return (
      <div
        role="alert"
        className="flex min-h-14 flex-wrap items-center gap-3 rounded-card border border-bad bg-bad-subtle px-4 py-3"
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-bad"
        />
        <p className="min-w-0 flex-1 text-body text-fg">
          서버와 연결이 끊겼습니다 (6초 이상 무응답).{" "}
          {lastServerTime === null
            ? "아직 받은 데이터가 없습니다."
            : `마지막 수신 ${formatKstTime(lastServerTime)} 기준 데이터이며 최신이 아닐 수 있습니다.`}
        </p>
        <button
          type="button"
          onClick={reconnect}
          className="h-(--layout-control-height) shrink-0 rounded-control border border-border-strong bg-surface px-3 text-body font-bold text-fg transition-colors duration-150 hover:bg-surface-muted"
        >
          재연결 시도
        </button>
      </div>
    );
  }

  return null;
}
