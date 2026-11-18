import { useEffect, useState } from "react";
import { openWhep } from "./whep";
import type { PeerConnectionLike, VideoStatus } from "./whep";

type UseWhepStreamOptions = {
  /** 테스트에서 가짜 연결을 넘긴다. 바뀌면 다시 연결하므로 고정된 값을 넘긴다. */
  createPeerConnection?: () => PeerConnectionLike | null;
  /** 받는 쪽 버퍼 목표(ms). 기본 0(실시간 우선). 바뀌면 다시 연결한다. */
  jitterBufferTargetMs?: number;
};

/**
 * 컴포넌트가 화면에 있는 동안 WHEP 영상 연결을 하나 유지한다. 끊기면 스스로 다시 붙고, 사라지면 연결과 트랙을 정리한다.
 *
 * `url`이 바뀌면(카메라 전환) 이전 연결을 닫고 새로 붙는다. 새 연결의 첫 상태가 오기 전에는
 * 이전 주소의 상태·영상을 보여 주지 않고 `connecting`과 영상 없음을 돌려준다.
 *
 * @param url WHEP 엔드포인트. null이면 연결하지 않고 `failed`를 돌려준다(주소 설정 없음).
 * @returns `stream`은 `<video>`의 `srcObject`에 넣는다.
 */
export function useWhepStream(
  url: string | null,
  { createPeerConnection, jitterBufferTargetMs }: UseWhepStreamOptions = {},
) {
  // 어느 주소에서 온 값인지 함께 둬서, 주소가 바뀐 뒤에는 이전 값을 버린다(effect 안에서 상태를 되돌리지 않는다).
  const [statusState, setStatusState] = useState<{
    url: string | null;
    status: VideoStatus;
  }>({ url, status: "connecting" });
  const [streamState, setStreamState] = useState<{
    url: string | null;
    stream: MediaStream | null;
  }>({ url, stream: null });

  useEffect(() => {
    if (url === null) {
      return;
    }
    const handle = openWhep({
      url,
      onStatus: (status) => setStatusState({ url, status }),
      onStream: (stream) => setStreamState({ url, stream }),
      jitterBufferTargetMs,
      createPeerConnection,
    });
    return () => handle.close();
  }, [url, createPeerConnection, jitterBufferTargetMs]);

  return {
    status:
      url === null
        ? ("failed" as const)
        : statusState.url === url
          ? statusState.status
          : ("connecting" as const),
    stream: streamState.url === url ? streamState.stream : null,
  };
}
