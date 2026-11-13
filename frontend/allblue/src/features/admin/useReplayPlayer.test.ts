import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReplayPlayer } from "./useReplayPlayer";

/** 초 단위로 딱 떨어지는 시작 시각 */
const START_MS = 1_000_000;
const SAMPLE_INTERVAL_MS = 500;
/** 1분 동안 0.5초 간격 샘플 */
const TIMES = Array.from(
  { length: 121 },
  (_, index) => START_MS + index * SAMPLE_INTERVAL_MS,
);
const END_MS = START_MS + 60_000;
/** 60Hz 화면의 한 프레임(ms) */
const FRAME_MS = 16;

/** 예약된 프레임 콜백을 시험에서 직접 돌린다. */
let frames: Map<number, FrameRequestCallback>;
let clock: number;

/** 시간을 `ms` 흘리고 예약된 프레임을 한 번 돌린다. */
function runFrame(ms: number) {
  clock += ms;
  const callbacks = [...frames.values()];
  frames.clear();
  act(() => {
    callbacks.forEach((callback) => callback(clock));
  });
}

/** 렌더 횟수를 함께 세며 훅을 렌더한다. */
function renderPlayer(times: readonly number[] = TIMES) {
  const renders = { count: 0 };
  const view = renderHook(() => {
    renders.count += 1;
    return useReplayPlayer(times);
  });
  return { ...view, renders };
}

describe("useReplayPlayer", () => {
  beforeEach(() => {
    frames = new Map();
    clock = 0;
    let nextId = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      nextId += 1;
      frames.set(nextId, callback);
      return nextId;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames.delete(id);
    });
    vi.spyOn(performance, "now").mockImplementation(() => clock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("샘플과 표시 초가 그대로이면 프레임이 돌아도 다시 렌더하지 않는다", () => {
    // given
    const { result, renders } = renderPlayer();
    act(() => result.current.toggle());
    const rendersAtStart = renders.count;

    // when
    for (let frame = 0; frame < 31; frame += 1) {
      runFrame(FRAME_MS);
    }

    // then
    expect(renders.count).toBe(rendersAtStart);
    expect(result.current.time).toBe(START_MS);
  });

  it("다음 샘플로 넘어가는 프레임에 바로 다시 렌더한다", () => {
    // given
    const { result, renders } = renderPlayer();
    act(() => result.current.toggle());
    for (let frame = 0; frame < 31; frame += 1) {
      runFrame(FRAME_MS);
    }
    const rendersBefore = renders.count;

    // when
    runFrame(FRAME_MS);

    // then
    expect(renders.count).toBe(rendersBefore + 1);
    expect(result.current.time).toBe(START_MS + 32 * FRAME_MS);
  });

  it("샘플 간격이 길어도 표시 초가 바뀌면 다시 렌더한다", () => {
    // given
    const { result, renders } = renderPlayer([START_MS, START_MS + 10_000]);
    act(() => result.current.toggle());
    runFrame(900);
    const rendersBefore = renders.count;

    // when
    runFrame(200);

    // then
    expect(renders.count).toBe(rendersBefore + 1);
    expect(result.current.time).toBe(START_MS + 1_100);
  });

  it("프레임 수보다 적게 렌더해도 재생 시각은 어긋나지 않는다", () => {
    // given
    const { result, renders } = renderPlayer();
    act(() => result.current.toggle());
    const rendersAtStart = renders.count;

    // when
    for (let frame = 0; frame < 60; frame += 1) {
      runFrame(FRAME_MS);
    }
    act(() => result.current.toggle());

    // then
    expect(result.current.time).toBe(START_MS + 60 * FRAME_MS);
    expect(renders.count - rendersAtStart).toBeLessThan(5);
  });

  it("속도를 8배로 올리면 시각이 8배로 흐른다", () => {
    // given
    const { result } = renderPlayer();
    act(() => result.current.setSpeed(8));
    act(() => result.current.toggle());

    // when
    runFrame(100);

    // then
    expect(result.current.time).toBe(START_MS + 800);
  });

  it("끝에 닿으면 끝 시각에서 멈춘다", () => {
    // given
    const { result } = renderPlayer();
    act(() => result.current.seek(END_MS - 5));
    act(() => result.current.toggle());

    // when
    runFrame(FRAME_MS);

    // then
    expect(result.current.time).toBe(END_MS);
    expect(result.current.playing).toBe(false);
    expect(frames.size).toBe(0);
  });

  it("끝에서 다시 재생하면 처음부터 시작한다", () => {
    // given
    const { result } = renderPlayer();
    act(() => result.current.seek(END_MS));

    // when
    act(() => result.current.toggle());

    // then
    expect(result.current.time).toBe(START_MS);
    expect(result.current.playing).toBe(true);
  });

  it("멈추면 샘플이 그대로여도 멈춘 순간의 시각을 보여 주고, 다시 재생하면 이어서 간다", () => {
    // given
    const { result } = renderPlayer();
    act(() => result.current.toggle());
    runFrame(FRAME_MS);

    // when
    act(() => result.current.toggle());
    const pausedAt = result.current.time;
    clock += 5_000;
    act(() => result.current.toggle());
    runFrame(SAMPLE_INTERVAL_MS);

    // then
    expect(pausedAt).toBe(START_MS + FRAME_MS);
    expect(result.current.time).toBe(START_MS + FRAME_MS + SAMPLE_INTERVAL_MS);
  });

  it("재생 중에 위치를 옮기면 바로 보여 주고 그 위치부터 이어서 간다", () => {
    // given
    const { result } = renderPlayer();
    act(() => result.current.toggle());
    runFrame(FRAME_MS);

    // when
    act(() => result.current.seek(START_MS + 30_000));
    const seekedTo = result.current.time;
    runFrame(SAMPLE_INTERVAL_MS);

    // then
    expect(seekedTo).toBe(START_MS + 30_000);
    expect(result.current.time).toBe(START_MS + 30_000 + SAMPLE_INTERVAL_MS);
  });
});
