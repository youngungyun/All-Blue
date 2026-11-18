import { Maximize, Minimize, Pause, Play } from "lucide-react";
import { useRef } from "react";
import type { MouseEvent } from "react";
import Spinner from "../../components/Spinner";
import { useFullscreen } from "../../hooks/useFullscreen";
import { useStageHotkeys } from "../../hooks/useStageHotkeys";
import { cn } from "../../lib/cn";
import { formatDepth } from "../../lib/format";
import { CAMERA_LABEL, VIDEO_STATUS_VIEW } from "../../lib/labels";
import { useWhepStream } from "../../realtime/useWhepStream";
import { robotCamWhepUrl } from "../../realtime/whep";
import type {
  CameraType,
  PeerConnectionLike,
  VideoStatus,
} from "../../realtime/whep";
import { useRobotStateStore } from "../../stores/robotStateStore";
import { useVideoPlayback } from "./useVideoPlayback";

type CameraStageProps = {
  /** 보여 줄 카메라 */
  camera: CameraType;
  /** 테스트에서 가짜 WebRTC 연결을 넘긴다. */
  createPeerConnection?: () => PeerConnectionLike | null;
};

/** 영상 위 작은 표시(LIVE, 수심) 공통 모양. 영상 색과 상관없이 읽히도록 어두운 배경을 깐다. */
const OVERLAY_CHIP =
  "inline-flex h-6 items-center gap-1 rounded-control bg-black/70 px-2 text-caption font-bold text-white";

/** 영상 위 조작 버튼. 마우스를 올리거나 키보드로 포커스할 때만 보이고, 터치 화면은 항상 보인다. */
const HOVER_REVEAL =
  "opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";

/** 전방 카메라의 받는 쪽 버퍼 목표(ms). 전방 영상만 이만큼 늦춰 재생하고, 하단은 실시간(0)을 유지한다. */
const FRONT_JITTER_BUFFER_MS = 1_000;

/**
 * 로봇 카메라 하나의 실시간 영상 영역(WebRTC, WHEP). 전체화면(Figma 16:1517)
 *
 * `camera`로 받은 카메라 하나에만 연결한다. `CameraCard`가 전방·하단 영역을 한 카드 안에 위아래로 둔다.
 * 어느 카메라인지는 영상 안이 아니라 영상 위의 소제목("전방 카메라")으로 보여 준다.
 *
 * 연결·재연결·영상 정지 판정은 `realtime/whep.ts`가 한다. 끊기면 스스로 다시 붙으므로 다시 연결 버튼은 두지 않는다.
 * 스트리밍 상태는 헤더 배지 없이 영상 위에만 보여 준다. 처음 연결하는 동안에는 스피너와 "영상 연결 중"을, 연결에 실패하면(송출이 없는 경우 포함) 실패 메시지를 보여 주고, 다시 붙는 동안에도 "끊김"을 유지한다.
 * 전체화면은 영상이 나오기 전(연결 중·실패)에도 쓸 수 있다.
 * 재생·정지와 전체화면은 영상 안의 버튼(마우스를 올리면 보임)과 단축키로 한다.
 * - Space, K: 재생·정지 / F: 전체화면 — 영상 영역을 누른 뒤나 영상 안 버튼에 포커스가 있을 때
 * - 영상 영역 더블클릭: 전체화면 열기·닫기. 영상 안 버튼을 빠르게 두 번 누른 것은 제외한다.
 *
 * 브라우저 기본 컨트롤(`controls`)은 쓰지 않는다. 실시간 영상에 의미 없는 재생 시간 막대가 나오고,
 * `<video>`만 전체화면이 되어 LIVE·수심 표시가 사라지기 때문이다.
 */
export default function CameraStage({
  camera,
  createPeerConnection,
}: CameraStageProps) {
  const url = robotCamWhepUrl(camera);
  const { status, stream } = useWhepStream(url, {
    createPeerConnection,
    jitterBufferTargetMs: camera === "front" ? FRONT_JITTER_BUFFER_MS : 0,
  });
  const stageRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(stageRef);
  const { videoRef, paused, togglePlay, onPlay, onPause } =
    useVideoPlayback(stream);
  const view = VIDEO_STATUS_VIEW[status];
  const hasPicture = status === "live" || status === "stalled";

  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    // 재생·전체화면 버튼을 빠르게 두 번 누른 것까지 전체화면으로 바꾸지 않는다.
    if (
      !fullscreen.supported ||
      (event.target instanceof Element && event.target.closest("button"))
    ) {
      return;
    }
    fullscreen.toggle();
  };

  useStageHotkeys(stageRef, {
    onTogglePlay: hasPicture ? togglePlay : null,
    onToggleFullscreen: fullscreen.supported ? fullscreen.toggle : null,
  });

  return (
    <section
      aria-labelledby={`camera-${camera}-title`}
      className="flex flex-col gap-2"
    >
      <h3
        id={`camera-${camera}-title`}
        className="text-label font-bold text-fg"
      >
        {CAMERA_LABEL[camera]} 카메라
      </h3>
      {/* 상태는 영상 위(LIVE, 스피너, 안내 문구)에 보여 주므로 헤더 배지는 두지 않는다. 상태가 바뀔 때만 스크린 리더에 알린다. */}
      <p role="status" className="sr-only">
        {CAMERA_LABEL[camera]} 카메라 영상 상태: {view.label}
      </p>
      {/* 영상 플레이어처럼 테마와 상관없이 어두운 배경을 쓴다. 전체화면에서도 글자가 보인다. */}
      <div
        ref={stageRef}
        // 마우스 사용자를 위한 지름길이다. 키보드는 F 키와 전체화면 버튼으로 같은 일을 한다.
        onDoubleClick={handleDoubleClick}
        className="group relative aspect-video overflow-hidden rounded-card bg-black [&:fullscreen]:rounded-none"
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label={`로봇 ${CAMERA_LABEL[camera]} 카메라 실시간 영상`}
          onPlay={onPlay}
          onPause={onPause}
          className={cn(
            // 전체화면에서는 레터박스 없이 화면을 채운다. 화면 비율이 16:9와 다르면 영상 가장자리가 조금 잘린다.
            "absolute inset-0 size-full object-contain group-[:fullscreen]:object-cover",
            !hasPicture && "invisible",
          )}
        />

        {hasPicture && (
          <div className="absolute right-3 bottom-3">
            <DepthChip />
          </div>
        )}

        <div className="absolute top-3 left-3">
          {status === "live" && !paused && (
            <span className={OVERLAY_CHIP}>
              <span aria-hidden="true" className="size-2 rounded-full bg-bad" />
              LIVE
            </span>
          )}
          {hasPicture && paused && (
            <span className={OVERLAY_CHIP}>
              {/* LIVE의 빨간 점처럼 상태를 점으로도 보여 준다. 영상 위 어두운 배경이라 테마와 무관한 노란색을 쓴다. */}
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-paused-dot"
              />
              일시정지
            </span>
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
              // 연결 중·실패 표시 위에서도 누를 수 있도록 맨 위에 둔다.
              "absolute top-3 right-3 z-10 h-8 px-2",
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
    </section>
  );
}

/** 영상 위 현재 수심. 영상이 나올 때만 보인다. 0.5초마다 바뀌는 값이라 이 표시만 store를 구독한다. */
function DepthChip() {
  const depth = useRobotStateStore((state) => state.latest?.depth_m ?? null);
  return <span className={OVERLAY_CHIP}>수심 {formatDepth(depth)}</span>;
}

type StatusOverlayProps = {
  status: VideoStatus;
  /** `VITE_MEDIA_BASE_URL`이 있는지 */
  configured: boolean;
};

/**
 * 영상이 없거나 멈췄을 때 이유를 영상 자리에 보여 준다. 배경이 항상 어두워 흰 글자를 쓴다.
 * 영상 위의 조작 버튼(전체화면 등)을 가리지 않도록 이 표시는 마우스·터치를 받지 않는다.
 */
function StatusOverlay({ status, configured }: StatusOverlayProps) {
  if (status === "live") {
    return null;
  }
  if (status === "stalled") {
    return (
      <p className="pointer-events-none absolute inset-x-3 bottom-14 rounded-control bg-black/70 px-3 py-2 text-center text-label text-white">
        새 영상이 들어오지 않습니다. 마지막 화면을 보여 주는 중입니다.
      </p>
    );
  }

  // 처음 연결하는 동안만 스피너를 돌리고, 무엇을 기다리는지 글자로 함께 쓴다.
  if (configured && status === "connecting") {
    return (
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="flex flex-col items-center gap-2">
          <Spinner label="영상 연결 중" className="size-10 text-white/80" />
          {/* 스피너 이름과 같은 글자라 스크린 리더에는 한 번만 읽힌다. */}
          <p aria-hidden="true" className="text-label text-white/70">
            영상 연결 중
          </p>
        </div>
      </div>
    );
  }

  const { message, detail } = overlayMessage(status, configured);

  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="text-body font-bold text-white">{message}</p>
        {detail && <p className="text-label text-white/70">{detail}</p>}
      </div>
    </div>
  );
}

/**
 * 영상이 나오지 않는 이유를 글자로 정한다.
 *
 * - 주소 설정이 없거나 브라우저가 지원하지 않으면 기다려도 풀리지 않으므로 그 이유를 쓴다.
 * - 연결 실패(송출이 없거나 서버에 닿지 않음)는 스스로 다시 붙는다고 알린다. 다시 붙는 동안에도 실패 표시를 유지한다.
 */
function overlayMessage(
  status: VideoStatus,
  configured: boolean,
): { message: string; detail: string | null } {
  if (!configured) {
    return {
      message: "영상 서버 주소가 설정되지 않았습니다.",
      detail: "VITE_MEDIA_BASE_URL을 확인해 주세요.",
    };
  }
  if (status === "failed") {
    return {
      message: "영상 연결에 실패했습니다.",
      detail: "송출이 시작되면 자동으로 다시 연결합니다.",
    };
  }
  return {
    message: "이 브라우저에서는 실시간 영상을 재생할 수 없습니다.",
    detail: null,
  };
}
