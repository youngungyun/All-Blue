import { useCallback, useEffect, useRef, useState } from "react";

/** 재생 속도(배) */
export type ReplaySpeed = 1 | 2 | 4 | 8;

/**
 * 리플레이 재생 시각을 움직인다. 재생 중에는 화면 프레임마다 지난 시간 × 속도만큼 앞으로 간다.
 * 끝에 닿으면 멈추고, 끝에서 다시 재생하면 처음부터 시작한다.
 *
 * @param startMs 재생 구간 시작(ms)
 * @param endMs 재생 구간 끝(ms)
 */
export function useReplayPlayer(startMs: number, endMs: number) {
  const [time, setTime] = useState(startMs);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  // 프레임 콜백이 최신 시각을 읽도록 상태와 같이 둔다.
  const timeRef = useRef(startMs);

  useEffect(() => {
    if (!playing) {
      return;
    }
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const next = Math.min(timeRef.current + (now - last) * speed, endMs);
      last = now;
      timeRef.current = next;
      setTime(next);
      if (next >= endMs) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, endMs]);

  const seek = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, startMs), endMs);
      timeRef.current = clamped;
      setTime(clamped);
    },
    [startMs, endMs],
  );

  // 단축키 훅이 매 프레임 다시 등록되지 않도록 재생 상태가 바뀔 때만 새로 만든다.
  const toggle = useCallback(() => {
    if (!playing && timeRef.current >= endMs) {
      seek(startMs);
    }
    setPlaying(!playing);
  }, [playing, seek, startMs, endMs]);

  return { time, playing, speed, setSpeed, seek, toggle };
}
