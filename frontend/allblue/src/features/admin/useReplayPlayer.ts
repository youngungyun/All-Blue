import { useCallback, useEffect, useRef, useState } from "react";
import { liveSampleIndexAt } from "../../lib/replay";

/** 재생 속도(배) */
export type ReplaySpeed = 1 | 2 | 4 | 8;

/** 표시 시각은 초 단위다. 이 값이 바뀌면 시각 글자를 다시 그린다. */
function displaySecond(timeMs: number): number {
  return Math.floor(timeMs / 1000);
}

/**
 * 리플레이 재생 시각을 움직인다. 재생 위치는 화면 프레임마다 지난 시간 × 속도만큼 앞으로 간다.
 *
 * 플레이어 전체가 다시 그려지므로 화면에 보여 주는 `time`은 프레임마다 바꾸지 않고, 보여 줄 샘플이나 표시 초가 바뀔 때만 맞춘다.
 * 샘플이 바뀌거나 데이터가 없는 구간에 들어가고 나오는 프레임에 바로 맞추므로 자세가 일정한 간격으로 바뀐다.
 * 멈추거나, 끝에 닿거나, 위치를 옮겨도 바로 맞춘다.
 * 끝에 닿으면 멈추고, 끝에서 다시 재생하면 처음부터 시작한다.
 *
 * @param times 샘플 측정 시각(ms), 오름차순. 첫 값과 마지막 값이 재생 구간이다.
 */
export function useReplayPlayer(times: readonly number[]) {
  const startMs = times[0] ?? 0;
  const endMs = times.at(-1) ?? startMs;
  const [time, setTime] = useState(startMs);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  // 실제 재생 위치. 프레임마다 바뀌고, `time`은 샘플이나 표시 초가 바뀔 때 이 값을 따라간다.
  const timeRef = useRef(startMs);

  useEffect(() => {
    if (!playing) {
      return;
    }
    let last = performance.now();
    let shownSample = liveSampleIndexAt(times, timeRef.current);
    let shownSecond = displaySecond(timeRef.current);
    let frame = requestAnimationFrame(function tick(now) {
      const next = Math.min(timeRef.current + (now - last) * speed, endMs);
      last = now;
      timeRef.current = next;
      if (next >= endMs) {
        setTime(next);
        setPlaying(false);
        return;
      }
      const sample = liveSampleIndexAt(times, next);
      const second = displaySecond(next);
      if (sample !== shownSample || second !== shownSecond) {
        shownSample = sample;
        shownSecond = second;
        setTime(next);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, times, endMs]);

  const seek = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, startMs), endMs);
      timeRef.current = clamped;
      setTime(clamped);
    },
    [startMs, endMs],
  );

  // 단축키 훅이 재생 위치가 바뀔 때마다 다시 등록되지 않도록 재생 상태가 바뀔 때만 새로 만든다.
  const toggle = useCallback(() => {
    if (!playing && timeRef.current >= endMs) {
      seek(startMs);
    }
    if (playing) {
      // 화면 시각은 샘플이나 표시 초가 바뀔 때만 맞추므로, 멈춘 순간의 위치로 맞춘다.
      setTime(timeRef.current);
    }
    setPlaying(!playing);
  }, [playing, seek, startMs, endMs]);

  return { time, playing, speed, setSpeed, seek, toggle };
}
