import { Maximize, Minimize, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Card from "../../components/Card";
import StatusBadge from "../../components/StatusBadge";
import { useFullscreen } from "../../hooks/useFullscreen";
import { cn } from "../../lib/cn";
import { formatDepth } from "../../lib/format";
import { VIDEO_STATUS_VIEW } from "../../lib/labels";
import { useWhepStream } from "../../realtime/useWhepStream";
import { robotCamWhepUrl } from "../../realtime/whep";
import type { PeerConnectionLike, VideoStatus } from "../../realtime/whep";
import { useRobotStateStore } from "../../stores/robotStateStore";

type CameraCardProps = {
  className?: string;
  /** 테스트에서 가짜 WebRTC 연결을 넘긴다. */
  createPeerConnection?: () => PeerConnectionLike | null;
};

/** 영상 위 작은 표시(LIVE, 수심) 공통 모양. 영상 색과 상관없이 읽히도록 어두운 배경을 깐다. */
const OVERLAY_CHIP =
  "inline-flex h-6 items-center gap-1 rounded-control bg-black/70 px-2 text-caption font-bold text-white";

/** 영상 위 조작 버튼. 마우스를 올리거나 키보드로 포커스할 때만 보이고, 터치 화면은 항상 보인다. */
const HOVER_REVEAL =
  "opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";

/** 단축키를 무시할 곳. 글자를 입력하는 요소에서는 키를 가로채지 않는다. */
const TYPING_TARGET = "input, textarea, select, [contenteditable='true']";

/**
 * 로봇 카메라 실시간 영상(WebRTC, WHEP). Figma 메인 "카메라 실시간 스트리밍"(67:356), 전체화면(16:1517)
 *
 * 연결·재연결·영상 정지 판정은 `realtime/whep.ts`가 한다. 끊기면 스스로 다시 붙으므로 다시 연결 버튼은 두지 않는다.
 * 재생·정지와 전체화면은 영상 안의 버튼(마우스를 올리면 보임)과 단축키로 한다.
 * - Space, K: 재생·정지 / F: 전체화면 — 영상 영역을 누른 뒤나 영상 안 버튼에 포커스가 있을 때
 *
 * 브라우저 기본 컨트롤(`controls`)은 쓰지 않는다. 실시간 영상에 의미 없는 재생 시간 막대가 나오고,
 * `<video>`만 전체화면이 되어 LIVE·수심 표시가 사라지기 때문이다.
 */
export default function CameraCard({
  className,
  createPeerConnection,
}: CameraCardProps) {
  const url = robotCamWhepUrl();
  const { status, stream } = useWhepStream(url, { createPeerConnection });
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(stageRef);
  const [paused, setPaused] = useState(false);
  const view = VIDEO_STATUS_VIEW[status];
  const hasPicture = status === "live" || status === "stalled";

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
    }
  }, [stream]);

  // 화면 표시용 `paused`는 pause 이벤트 뒤에야 바뀐다. 클릭 직후 바로 Space를 눌러도 맞게 돌도록 영상의 실제 상태를 읽는다.
  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused) {
      video.play().catch((error: unknown) => {
        console.warn("[camera] 재생하지 못했습니다.", error);
      });
    } else {
      video.pause();
    }
  }, []);

  useStageHotkeys(stageRef, {
    onTogglePlay: hasPicture ? togglePlay : null,
    onToggleFullscreen: fullscreen.supported ? fullscreen.toggle : null,
  });

  return (
    <Card
      title="카메라 실시간 스트리밍"
      className={className}
      actions={
        <>
          <span className="text-caption text-fg-muted">스트리밍 상태</span>
          <StatusBadge {...view} beating={status === "live"} />
        </>
      }
    >
      {/* 상태가 바뀔 때만 스크린 리더에 알린다. */}
      <p role="status" className="sr-only">
        카메라 영상 상태: {view.label}
      </p>
      {/* 영상 플레이어처럼 테마와 상관없이 어두운 배경을 쓴다. 전체화면에서도 글자가 보인다. */}
      <div
        ref={stageRef}
        className="group relative aspect-video overflow-hidden rounded-card bg-black [&:fullscreen]:rounded-none"
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="로봇 카메라 실시간 영상"
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          className={cn(
            // 전체화면에서는 레터박스 없이 화면을 채운다. 화면 비율이 16:9와 다르면 영상 가장자리가 조금 잘린다.
            "absolute inset-0 size-full object-contain group-[:fullscreen]:object-cover",
            !hasPicture && "invisible",
          )}
        />

        <div className="absolute top-3 left-3">
          <DepthChip />
        </div>

        <div className="absolute bottom-3 left-3">
          {status === "live" && !paused && (
            <span className={OVERLAY_CHIP}>
              <span aria-hidden="true" className="size-2 rounded-full bg-bad" />
              LIVE
            </span>
          )}
          {hasPicture && paused && (
            <span className={OVERLAY_CHIP}>일시정지</span>
          )}
        </div>

        {hasPicture && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={paused ? "영상 재생" : "영상 일시정지"}
            aria-keyshortcuts="Space"
            className={cn(
              "absolute top-1/2 left-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-play-button text-fg shadow-popover",
              // 멈춰 있으면 다시 재생할 수 있게 항상 보인다.
              !paused && HOVER_REVEAL,
            )}
          >
            {paused ? (
              <Play className="size-6" aria-hidden="true" />
            ) : (
              <Pause className="size-6" aria-hidden="true" />
            )}
          </button>
        )}

        {fullscreen.supported && (
          <button
            type="button"
            onClick={fullscreen.toggle}
            aria-label={
              fullscreen.active ? "전체화면 종료" : "전체화면으로 보기"
            }
            aria-keyshortcuts="F"
            className={cn(
              OVERLAY_CHIP,
              "absolute top-3 right-3 h-8 px-2",
              HOVER_REVEAL,
            )}
          >
            {fullscreen.active ? (
              <>
                <Minimize className="size-4" aria-hidden="true" />
                전체화면 종료 (Esc)
              </>
            ) : (
              <Maximize className="size-4" aria-hidden="true" />
            )}
          </button>
        )}

        <StatusOverlay status={status} configured={url !== null} />
      </div>
    </Card>
  );
}

type StageHotkeys = {
  /** null이면 재생·정지 단축키를 쓰지 않는다(영상이 없을 때). */
  onTogglePlay: (() => void) | null;
  /** null이면 전체화면 단축키를 쓰지 않는다(브라우저 미지원). */
  onToggleFullscreen: (() => void) | null;
};

/**
 * 영상 영역 단축키. 페이지 어디서나 Space를 가로채면 스크롤이 막히므로,
 * 영상 영역을 마지막으로 눌렀거나 영상 안 버튼에 포커스가 있을 때만 받는다.
 * 버튼에 포커스가 있으면 Space는 버튼이 직접 처리하므로 건드리지 않는다.
 */
function useStageHotkeys(
  stageRef: React.RefObject<HTMLDivElement | null>,
  { onTogglePlay, onToggleFullscreen }: StageHotkeys,
) {
  const selectedRef = useRef(false);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const stage = stageRef.current;
      selectedRef.current =
        stage !== null &&
        event.target instanceof Node &&
        stage.contains(event.target);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      const stage = stageRef.current;
      const target = event.target;
      if (
        stage === null ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (target instanceof Element && target.closest(TYPING_TARGET) !== null)
      ) {
        return;
      }
      const focusInStage = target instanceof Node && stage.contains(target);
      if (!selectedRef.current && !focusInStage) {
        return;
      }
      const onButton =
        target instanceof Element && target.closest("button") !== null;
      const key = event.key.toLowerCase();

      if ((event.code === "Space" && !onButton) || key === "k") {
        if (onTogglePlay) {
          event.preventDefault();
          if (!event.repeat) {
            onTogglePlay();
          }
        }
      } else if (key === "f" && onToggleFullscreen && !event.repeat) {
        event.preventDefault();
        onToggleFullscreen();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [stageRef, onTogglePlay, onToggleFullscreen]);
}

/** 영상 위 현재 수심. 0.5초마다 바뀌는 값이라 이 표시만 store를 구독한다. */
function DepthChip() {
  const depth = useRobotStateStore((state) => state.latest?.depth_m ?? null);
  return <span className={OVERLAY_CHIP}>수심 {formatDepth(depth)}</span>;
}

type StatusOverlayProps = {
  status: VideoStatus;
  /** `VITE_MEDIA_BASE_URL`이 있는지 */
  configured: boolean;
};

/** 영상이 없거나 멈췄을 때 이유를 영상 자리에 보여 준다. 배경이 항상 어두워 흰 글자를 쓴다. */
function StatusOverlay({ status, configured }: StatusOverlayProps) {
  if (status === "live") {
    return null;
  }
  if (status === "stalled") {
    return (
      <p className="absolute inset-x-3 bottom-14 rounded-control bg-black/70 px-3 py-2 text-center text-label text-white">
        새 영상이 들어오지 않습니다. 마지막 화면을 보여 주는 중입니다.
      </p>
    );
  }

  let message: string;
  let detail: string | null = null;
  if (!configured) {
    message = "영상 서버 주소가 설정되지 않았습니다.";
    detail = "VITE_MEDIA_BASE_URL을 확인해 주세요.";
  } else if (status === "unsupported") {
    message = "이 브라우저에서는 실시간 영상을 재생할 수 없습니다.";
  } else if (status === "connecting") {
    message = "영상 연결 중…";
  } else {
    message = "영상을 받을 수 없습니다.";
  }

  return (
    <div className="absolute inset-0 grid place-items-center p-4">
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="text-body font-bold text-white">{message}</p>
        {detail && <p className="text-label text-white/70">{detail}</p>}
      </div>
    </div>
  );
}
