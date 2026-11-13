import { useRef } from "react";
import Card from "../../components/Card";
import { formatKstTimeOfMs } from "../../lib/time";
import { cn } from "../../lib/cn";
import { useSignalCanvas } from "./useSignalCanvas";
import { useSignalFeed } from "./useSignalFeed";

/** 그래프 줄 색 설명. 색은 `useSignalCanvas`의 줄 색과 같다. */
const LEGEND = [
  { label: "heartbeat (1초)", dotClass: "bg-bad" },
  { label: "로봇 상태 (0.5초)", dotClass: "bg-ok" },
  { label: "수거 기록", dotClass: "bg-accent" },
  { label: "연결 상태 변경 (점선)", dotClass: "bg-warn" },
];

/**
 * 받은 실시간 데이터를 심전도처럼 보여 주는 카드.
 *
 * heartbeat, 로봇 상태, 수거 기록을 줄마다 따로 그리고, 연결 상태 변경은 모든 줄을 가로지르는 점선으로 표시한다.
 * 목 데이터든 실제 로봇이든 서버를 거쳐 SSE로 들어온 것만 그리므로, 대시보드에 반영되는 것과 같은 신호다.
 */
export default function SignalMonitorCard() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { pulses, recent } = useSignalFeed();
  useSignalCanvas(canvas, pulses);

  return (
    <Card title="실시간 수신 신호">
      <canvas
        ref={canvas}
        role="img"
        aria-label="실시간 수신 신호 그래프. 위에서부터 heartbeat, 로봇 상태, 수거 기록을 줄마다 심전도처럼 표시한다."
        className="h-72 w-full rounded-control bg-surface-muted"
      />
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-label text-fg-muted">
        {LEGEND.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-full", item.dotClass)}
            />
            {item.label}
          </li>
        ))}
      </ul>
      <section aria-label="최근 수신">
        <h3 className="mb-2 text-body font-bold text-fg">최근 수신</h3>
        {recent.length === 0 ? (
          <p className="text-body text-fg-muted">
            아직 받은 수거·연결 이벤트가 없습니다.
          </p>
        ) : (
          <ol aria-live="polite" className="flex flex-col gap-1">
            {recent.map((item) => (
              <li key={item.id} className="flex gap-3 text-body">
                <time className="text-fg-muted tabular-nums">
                  {formatKstTimeOfMs(item.at)}
                </time>
                <span
                  className={cn(
                    "font-bold",
                    item.kind === "collection" ? "text-accent" : "text-warn",
                  )}
                >
                  {item.kind === "collection" ? "수거" : "연결"}
                </span>
                <span className="text-fg">{item.label}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </Card>
  );
}
