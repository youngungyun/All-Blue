/**
 * 카메라 영상 상태.
 *
 * - `connecting`: 미디어 서버에 붙는 중(첫 프레임 전)
 * - `live`: 새 프레임이 들어오고 있음
 * - `stalled`: 연결은 살아 있지만 새 프레임이 2초 넘게 없음(Figma "영상 정지")
 * - `failed`: 연결 실패·끊김. 일정 간격으로 다시 붙으며, 다시 붙는 동안에도 `failed`를 유지하다가 첫 프레임이 들어오면 `live`가 된다.
 * - `unsupported`: 브라우저가 WebRTC를 지원하지 않음. 다시 붙지 않는다.
 *
 * @see docs/communication_spec.md "카메라 영상 실시간 스트리밍 명세서"
 */
export type VideoStatus =
  "connecting" | "live" | "stalled" | "failed" | "unsupported";

/** `RTCPeerConnection` 중 이 모듈이 쓰는 부분. 테스트에서 가짜 구현으로 바꾼다. */
export type PeerConnectionLike = {
  readonly connectionState: RTCPeerConnectionState;
  readonly iceGatheringState: RTCIceGatheringState;
  readonly localDescription: { readonly sdp: string } | null;
  addTransceiver(kind: "video", init: { direction: "recvonly" }): unknown;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  getStats(): Promise<{ forEach(callback: (stat: unknown) => void): void }>;
  getReceivers(): ReceiverLike[];
  addEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
};

/** `RTCRtpReceiver` 중 이 모듈이 쓰는 부분 */
type ReceiverLike = {
  readonly track: { stop(): void };
  /** 받는 쪽 버퍼 목표(ms). Chrome 등 일부 브라우저만 있다. */
  jitterBufferTarget?: number | null;
};

type WhepOptions = {
  /** WHEP 엔드포인트 전체 주소. 예: `http://localhost:8889/robot-front/whep` */
  url: string;
  onStatus: (status: VideoStatus) => void;
  /** 재생할 영상. 연결을 정리하면 null이 온다. */
  onStream: (stream: MediaStream | null) => void;
  /** 받는 쪽 버퍼 목표(ms). 기본 0은 실시간 우선이고, 키우면 그만큼 담아 뒀다가 늦게 재생한다. */
  jitterBufferTargetMs?: number;
  /** 기본값은 `new RTCPeerConnection`. 브라우저가 지원하지 않으면 null을 돌려준다. */
  createPeerConnection?: () => PeerConnectionLike | null;
  /** 첫 연결을 언제 시작할지 정한다. 기본값은 브라우저가 한가할 때(`scheduleWhenIdle`). 테스트에서 바꾼다. */
  scheduleConnect?: ScheduleConnect;
  fetchFn?: typeof fetch;
  now?: () => number;
};

/**
 * `run`을 나중에 부르도록 예약한다.
 *
 * @returns 예약을 취소하는 함수
 */
export type ScheduleConnect = (run: () => void) => () => void;

/** 열린 영상 연결을 다루는 손잡이 */
export type WhepHandle = {
  /** 연결·타이머를 모두 정리한다. 다시 쓰지 않는다. */
  close: () => void;
};

/** 새 프레임이 이 시간 넘게 없으면 "영상 정지" (Figma 상태 정의: 2초) */
export const STALL_MS = 2_000;
/** 이 시간 넘게 프레임이 없으면 연결이 죽었다고 보고 다시 붙는다. 첫 프레임을 기다리는 시간도 같다. */
export const DEAD_MS = 10_000;
/** 프레임 수를 확인하는 간격 */
export const STATS_INTERVAL_MS = 500;
/**
 * 재시도 간격: 2초에서 두 배씩, 최대 10초. 로봇 송출이 다시 시작되면 늦어도 10초 안에 화면이 돌아오게 한다.
 * 미디어 서버에는 10초마다 요청 하나라 부담이 거의 없다.
 */
export const RETRY_BASE_MS = 2_000;
export const RETRY_MAX_MS = 10_000;
/** ICE `disconnected`는 잠깐 끊겼다 돌아오기도 해서 이만큼 기다린 뒤 실패로 본다. */
const DISCONNECTED_GRACE_MS = 3_000;
/** 후보 수집(ICE gathering)을 기다리는 최대 시간. 넘으면 모은 후보만으로 보낸다. */
const ICE_GATHER_TIMEOUT_MS = 2_000;
/** 브라우저가 계속 바빠도 첫 연결을 이 시간 안에는 시작한다. 관제 화면이라 영상을 오래 미루지 않는다. */
export const CONNECT_IDLE_TIMEOUT_MS = 1_000;

/**
 * 브라우저가 한가할 때 `run`을 부른다. `requestIdleCallback`이 없는 브라우저(Safari)는 다음 태스크로 미룬다.
 *
 * 첫 `new RTCPeerConnection()`은 메인 스레드를 오래 막을 수 있어서(측정: 약 1초) 첫 화면을 그리는 동안에는 만들지 않는다.
 */
export const scheduleWhenIdle: ScheduleConnect = (run) => {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(run, { timeout: CONNECT_IDLE_TIMEOUT_MS });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(run, 0);
  return () => clearTimeout(id);
};

const defaultCreatePeerConnection = (): PeerConnectionLike | null =>
  typeof RTCPeerConnection === "undefined"
    ? null
    : new RTCPeerConnection({ bundlePolicy: "max-bundle" });

/** 로봇 카메라 종류. 전방과 하단 두 대다. */
export type CameraType = "front" | "bottom";

/** 카메라별 스트림 경로 기본값. 운영 로봇 카메라가 송출하는 경로다. */
export const DEFAULT_STREAM_PATH: Record<CameraType, string> = {
  front: "robot-front",
  bottom: "robot-bottom",
};

/**
 * 카메라별 스트림 경로 설정(`VITE_MEDIA_FRONT_STREAM_PATH`, `VITE_MEDIA_BOTTOM_STREAM_PATH`).
 * 값이 없으면 undefined다. `import.meta.env`는 이름을 정적으로 써야 Vite가 치환하므로 변수마다 따로 읽는다.
 */
function configuredStreamPath(camera: CameraType): string | undefined {
  return camera === "bottom"
    ? import.meta.env.VITE_MEDIA_BOTTOM_STREAM_PATH
    : import.meta.env.VITE_MEDIA_FRONT_STREAM_PATH;
}

/**
 * 로봇 카메라 WHEP 주소. `VITE_MEDIA_BASE_URL` 뒤에 카메라별 스트림 경로를 붙인다.
 * 경로는 전방 `robot-front`, 하단 `robot-bottom`이 기본이고,
 * 같은 미디어 서버를 쓰는 dev 대시보드는 환경 변수로 `robot-front-dev`처럼 다른 경로를 본다.
 *
 * @param camera 볼 카메라
 * @param baseUrl 미디어 서버 주소
 * @param streamPath 스트림 경로. 비어 있으면 카메라별 설정, 그것도 없으면 기본값
 * @returns 미디어 서버 주소가 없으면 null
 */
export function robotCamWhepUrl(
  camera: CameraType = "front",
  baseUrl: string | undefined = import.meta.env.VITE_MEDIA_BASE_URL,
  streamPath: string | undefined = configuredStreamPath(camera),
): string | null {
  if (!baseUrl) {
    return null;
  }
  const path =
    streamPath?.replace(/^\/+|\/+$/g, "") || DEFAULT_STREAM_PATH[camera];
  return `${baseUrl.replace(/\/+$/, "")}/${path}/whep`;
}

/**
 * 미디어 서버에서 카메라 영상을 WHEP로 받아 재생한다(받기 전용).
 *
 * - 시작: 첫 연결은 첫 화면을 그린 뒤로 미룬다(`scheduleWhenIdle`). 재시도와 네트워크 복구는 미루지 않는다.
 * - 연결: SDP offer를 `POST`(`application/sdp`)하고 201 응답의 answer를 적용한다.
 *   후보는 한꺼번에 보낸다(trickle ICE를 쓰지 않음). 응답의 `Location`은 세션 주소라 닫을 때 `DELETE`한다.
 * - 상태: 재생 여부가 아니라 WebRTC 통계의 디코딩한 프레임 수로 판단한다. 사용자가 일시정지해도 "영상 정지"가 되지 않는다.
 * - 복구: 실패, 끊김, 10초 넘는 정지는 모두 2·4·8·10초(최대 10초) 간격으로 다시 붙는다. 네트워크가 돌아오면(`online`) 바로 붙는다.
 * - 지연: 받는 쪽 버퍼 목표를 `jitterBufferTargetMs`(기본 0)로 둔다. 키우면 그만큼 늦게 재생한다(지원하는 브라우저만).
 */
export function openWhep({
  url,
  onStatus,
  onStream,
  jitterBufferTargetMs = 0,
  createPeerConnection = defaultCreatePeerConnection,
  scheduleConnect = scheduleWhenIdle,
  fetchFn = (input, init) => fetch(input, init),
  now = () => Date.now(),
}: WhepOptions): WhepHandle {
  let closed = false;
  let status: VideoStatus | null = null;
  /** 연결 시도마다 1씩 올린다. 늦게 끝난 이전 시도의 결과를 버리는 데 쓴다. */
  let generation = 0;
  let peer: PeerConnectionLike | null = null;
  let sessionUrl: string | null = null;
  let abort: AbortController | null = null;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let statsTimer: ReturnType<typeof setInterval> | undefined;
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let lastFrames = -1;
  let lastFrameAt = 0;
  let connectedAt = 0;

  function setStatus(next: VideoStatus) {
    if (next !== status) {
      status = next;
      onStatus(next);
    }
  }

  /** 지금 연결을 정리한다. 미디어 서버에 남지 않도록 세션도 지운다. */
  function teardown() {
    generation += 1;
    clearInterval(statsTimer);
    clearTimeout(disconnectTimer);
    abort?.abort();
    abort = null;
    if (sessionUrl) {
      // 응답을 기다리지 않는다. 페이지를 닫는 중이어도 보내지도록 keepalive를 켠다.
      fetchFn(sessionUrl, { method: "DELETE", keepalive: true }).catch(() => {
        // 세션은 미디어 서버가 시간이 지나면 스스로 정리한다.
      });
      sessionUrl = null;
    }
    if (peer) {
      for (const receiver of peer.getReceivers()) {
        receiver.track.stop();
      }
      peer.close();
      peer = null;
      onStream(null);
    }
    lastFrames = -1;
    lastFrameAt = 0;
  }

  /** 실패를 알리고 간격을 늘려 다시 붙는다. */
  function fail(reason: unknown) {
    if (closed) {
      return;
    }
    console.warn("[whep] 영상 연결 실패", reason);
    teardown();
    setStatus("failed");
    const delay = Math.min(RETRY_BASE_MS * 2 ** failures, RETRY_MAX_MS);
    failures += 1;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void connect(), delay);
  }

  async function connect() {
    teardown();
    const current = generation;
    const isCurrent = () => !closed && current === generation;

    const created = createPeerConnection();
    if (created === null) {
      setStatus("unsupported");
      return;
    }
    const pc = created;
    peer = pc;
    // 실패한 뒤 다시 붙는 동안에는 "끊김"을 유지한다. 첫 프레임이 들어오면 live가 된다.
    if (status !== "failed") {
      setStatus("connecting");
    }

    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addEventListener("track", (event) => {
      if (!isCurrent() || !isTrackEvent(event)) {
        return;
      }
      setJitterBuffer(event.receiver, jitterBufferTargetMs);
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      onStream(stream);
    });
    pc.addEventListener("connectionstatechange", () => {
      if (!isCurrent()) {
        return;
      }
      handleConnectionState(pc.connectionState);
    });

    try {
      await pc.setLocalDescription(await pc.createOffer());
      await waitForIceGathering(pc);
      if (!isCurrent()) {
        return;
      }
      const offerSdp = pc.localDescription?.sdp;
      if (!offerSdp) {
        throw new Error("SDP offer를 만들지 못했습니다.");
      }
      abort = new AbortController();
      const response = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: offerSdp,
        signal: abort.signal,
      });
      if (response.status !== 201) {
        throw new Error(`WHEP 응답 ${response.status}`);
      }
      const location = response.headers.get("Location");
      sessionUrl = location ? new URL(location, url).href : null;
      const answerSdp = await response.text();
      if (!isCurrent()) {
        return;
      }
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
      connectedAt = now();
      watchFrames(pc, current);
    } catch (error) {
      if (isCurrent()) {
        fail(error);
      }
    }
  }

  function handleConnectionState(state: RTCPeerConnectionState) {
    clearTimeout(disconnectTimer);
    if (state === "failed" || state === "closed") {
      fail(new Error(`연결 상태 ${state}`));
    } else if (state === "disconnected") {
      disconnectTimer = setTimeout(
        () => fail(new Error("연결 상태 disconnected")),
        DISCONNECTED_GRACE_MS,
      );
    }
  }

  /** 디코딩한 프레임 수로 영상이 흐르는지 본다. */
  function watchFrames(pc: PeerConnectionLike, current: number) {
    statsTimer = setInterval(() => {
      void pc.getStats().then((report) => {
        if (closed || current !== generation) {
          return;
        }
        const frames = decodedFrames(report);
        const time = now();
        if (frames !== null && frames > lastFrames) {
          lastFrames = frames;
          lastFrameAt = time;
          failures = 0;
          setStatus("live");
          return;
        }
        const since = time - (lastFrameAt || connectedAt);
        if (since > DEAD_MS) {
          fail(new Error(`${DEAD_MS}ms 동안 새 프레임 없음`));
        } else if (lastFrameAt > 0 && since > STALL_MS) {
          setStatus("stalled");
        }
      });
    }, STATS_INTERVAL_MS);
  }

  /** 네트워크가 돌아오면 재시도 대기를 건너뛰고 바로 붙는다. 간격도 처음으로 돌린다. */
  function handleOnline() {
    if (closed || status !== "failed") {
      return;
    }
    clearTimeout(retryTimer);
    failures = 0;
    void connect();
  }

  window.addEventListener("online", handleOnline);
  const cancelFirstConnect = scheduleConnect(() => void connect());

  return {
    close() {
      closed = true;
      cancelFirstConnect();
      clearTimeout(retryTimer);
      window.removeEventListener("online", handleOnline);
      teardown();
    },
  };
}

function isTrackEvent(event: Event): event is RTCTrackEvent {
  return "track" in event && "streams" in event;
}

/** 받는 쪽 버퍼 목표를 정한다. 0이면 실시간 우선, 키우면 그만큼 늦게 재생한다. 지원하지 않는 브라우저는 그대로 둔다. */
function setJitterBuffer(receiver: ReceiverLike, targetMs: number) {
  if ("jitterBufferTarget" in receiver) {
    try {
      receiver.jitterBufferTarget = targetMs;
    } catch {
      // 범위 밖 값으로 막는 브라우저가 있다. 기본 버퍼로 재생한다.
    }
  }
}

/** ICE 후보 수집이 끝나거나 제한 시간이 지날 때까지 기다린다. */
function waitForIceGathering(pc: PeerConnectionLike): Promise<void> {
  if (pc.iceGatheringState === "complete") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ICE_GATHER_TIMEOUT_MS);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

/**
 * 통계에서 영상 수신(`inbound-rtp`, video)의 디코딩한 프레임 수를 찾는다.
 *
 * @returns 아직 영상 통계가 없으면 null
 */
function decodedFrames(report: {
  forEach(callback: (stat: unknown) => void): void;
}): number | null {
  let frames: number | null = null;
  report.forEach((stat) => {
    if (
      typeof stat === "object" &&
      stat !== null &&
      "type" in stat &&
      stat.type === "inbound-rtp" &&
      "kind" in stat &&
      stat.kind === "video" &&
      "framesDecoded" in stat &&
      typeof stat.framesDecoded === "number"
    ) {
      frames = stat.framesDecoded;
    }
  });
  return frames;
}
