import { useEffect, useState } from "react";
import { openWhep } from "./whep";
import type { PeerConnectionLike, VideoStatus } from "./whep";

type UseWhepStreamOptions = {
  /** 테스트에서 가짜 연결을 넘긴다. 바뀌면 다시 연결하므로 고정된 값을 넘긴다. */
  createPeerConnection?: () => PeerConnectionLike | null;
};

/**
 * 컴포넌트가 화면에 있는 동안 WHEP 영상 연결을 하나 유지한다. 끊기면 스스로 다시 붙고, 사라지면 연결과 트랙을 정리한다.
 *
 * @param url WHEP 엔드포인트. null이면 연결하지 않고 `failed`를 돌려준다(주소 설정 없음).
 * @returns `stream`은 `<video>`의 `srcObject`에 넣는다.
 */
export function useWhepStream(
  url: string | null,
  { createPeerConnection }: UseWhepStreamOptions = {},
) {
  const [status, setStatus] = useState<VideoStatus>("connecting");
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (url === null) {
      return;
    }
    const handle = openWhep({
      url,
      onStatus: setStatus,
      onStream: setStream,
      createPeerConnection,
    });
    return () => handle.close();
  }, [url, createPeerConnection]);

  return {
    status: url === null ? ("failed" as const) : status,
    stream,
  };
}
