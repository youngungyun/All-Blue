import { useCallback, useEffect, useRef, useState } from "react";

/**
 * `<video>` 하나의 재생 상태를 다룬다. 스트림을 영상에 연결하고, 재생·정지를 토글한다.
 *
 * `paused`는 화면 표시용이라 영상의 `play`/`pause` 이벤트 뒤에야 바뀐다.
 * 그래서 `togglePlay`는 이 값이 아니라 영상의 실제 상태를 읽는다. 클릭 직후 바로 Space를 눌러도 맞게 돈다.
 *
 * @param stream 영상에 연결할 스트림. null이면 연결을 끊는다.
 * @returns `videoRef`는 `<video ref>`에, `onPlay`·`onPause`는 같은 `<video>`에 넘긴다.
 */
export function useVideoPlayback(stream: MediaStream | null) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
    }
  }, [stream]);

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

  const onPlay = useCallback(() => setPaused(false), []);
  const onPause = useCallback(() => setPaused(true), []);

  return { videoRef, paused, togglePlay, onPlay, onPause };
}
