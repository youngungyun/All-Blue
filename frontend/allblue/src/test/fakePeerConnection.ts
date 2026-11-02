import type { PeerConnectionLike } from "../realtime/whep";

/** 멈췄는지 기록하는 가짜 트랙 */
type FakeTrack = { stopped: boolean; stop(): void };

/**
 * 테스트용 가짜 `RTCPeerConnection`. jsdom에는 WebRTC가 없다.
 * 연결 상태, 디코딩한 프레임 수, track 이벤트를 테스트가 직접 정한다.
 */
export class FakePeerConnection
  extends EventTarget
  implements PeerConnectionLike
{
  connectionState: RTCPeerConnectionState = "new";
  iceGatheringState: RTCIceGatheringState = "complete";
  localDescription: { sdp: string } | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  closed = false;
  /** null이면 아직 영상 통계가 없다. */
  framesDecoded: number | null = null;
  readonly track: FakeTrack = {
    stopped: false,
    stop() {
      this.stopped = true;
    },
  };
  readonly receiver: { track: FakeTrack; jitterBufferTarget: number | null } = {
    track: this.track,
    jitterBufferTarget: 200,
  };
  readonly transceivers: { kind: string; direction: string }[] = [];

  addTransceiver(kind: "video", init: { direction: "recvonly" }) {
    this.transceivers.push({ kind, direction: init.direction });
    return {};
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: "offer", sdp: "v=0 offer" };
  }

  async setLocalDescription(description: RTCSessionDescriptionInit) {
    this.localDescription = { sdp: description.sdp ?? "" };
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.remoteDescription = description;
  }

  async getStats() {
    const stats =
      this.framesDecoded === null
        ? []
        : [
            { type: "inbound-rtp", kind: "audio", framesDecoded: 999 },
            {
              type: "inbound-rtp",
              kind: "video",
              framesDecoded: this.framesDecoded,
            },
          ];
    return {
      forEach: (callback: (stat: unknown) => void) => stats.forEach(callback),
    };
  }

  getReceivers() {
    return [this.receiver];
  }

  close() {
    this.closed = true;
  }

  /** 연결 상태를 바꾸고 `connectionstatechange`를 보낸다. */
  setConnectionState(state: RTCPeerConnectionState) {
    this.connectionState = state;
    this.dispatchEvent(new Event("connectionstatechange"));
  }

  /** 미디어 서버가 영상 트랙을 보낸 것처럼 `track` 이벤트를 보낸다. */
  emitTrack(stream: MediaStream) {
    const event = new Event("track");
    Object.assign(event, {
      track: this.track,
      streams: [stream],
      receiver: this.receiver,
    });
    this.dispatchEvent(event);
  }
}

/** 만든 가짜 연결을 모두 기억하는 생성 함수를 만든다. */
export function createFakePeers() {
  const peers: FakePeerConnection[] = [];
  return {
    peers,
    createPeerConnection: () => {
      const peer = new FakePeerConnection();
      peers.push(peer);
      return peer;
    },
    latest: () => {
      const peer = peers.at(-1);
      if (peer === undefined) {
        throw new Error("아직 만든 연결이 없습니다.");
      }
      return peer;
    },
  };
}

/** `MediaStream` 대신 넘기는 값. jsdom에는 `MediaStream`이 없다. */
export function fakeMediaStream(): MediaStream {
  return new EventTarget() as unknown as MediaStream;
}
