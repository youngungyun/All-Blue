import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { formatKstTime } from "../../lib/time";
import { SERVER_LOST_MS } from "../../realtime/stream";
import { useStreamControls } from "../../realtime/StreamContext";
import { useConnectionStore } from "../../stores/connectionStore";

type AlertBannerProps = {
  /** 색. `warn`은 노란 배너, `bad`는 빨간 배너 */
  tone: "warn" | "bad";
  /** 스크린 리더에 알리는 방식. 조용히는 `status`, 즉시는 `alert` */
  role: "status" | "alert";
  className?: string;
  children: ReactNode;
};

const BANNER_CLASS = {
  warn: { box: "border-warn bg-warn-subtle", dot: "bg-warn" },
  bad: { box: "border-bad bg-bad-subtle", dot: "bg-bad" },
};

/** 서버 연결 경고 배너의 공통 틀. 색 점과 본문을 한 줄에 둔다. */
function AlertBanner({ tone, role, className, children }: AlertBannerProps) {
  return (
    <div
      role={role}
      className={cn(
        "flex min-h-14 items-center gap-3 rounded-card border px-4 py-3",
        BANNER_CLASS[tone].box,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", BANNER_CLASS[tone].dot)}
      />
      {children}
    </div>
  );
}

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
      <AlertBanner tone="warn" role="status">
        <p className="text-body text-fg">
          서버 응답이 지연되고 있습니다. 표시된 정보가 최신이 아닐 수 있습니다.
        </p>
      </AlertBanner>
    );
  }

  if (server === "disconnected") {
    return (
      <AlertBanner tone="bad" role="alert" className="flex-wrap">
        <p className="min-w-0 flex-1 text-body text-fg">
          서버와 연결이 끊겼습니다 ({SERVER_LOST_MS / 1000}초 이상 무응답).{" "}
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
      </AlertBanner>
    );
  }

  return null;
}
